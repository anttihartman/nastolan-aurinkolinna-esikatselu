# LinnaGym → Vipunen ERP asiakashakemuksen tuontimuoto (`vipunen-linnagym-application-v1`)

LinnaGymin verkkolomake ([site/linnagym.html](../site/linnagym.html) + [site/js/linnagym-application.js](../site/js/linnagym-application.js)) muodostaa rakenteisen JSON-tiedoston, jonka kenttänimet ja tietotyypit vastaavat suoraan **Vipunen ERP:n** (`anttihartman/vipunen`) myyntiasiakas-, sopimus- ja Netvisor Sign -moduuleja.

## Kytkentä Vipunen ERP:n nykyisiin rajapintoihin

| Vaihe Vipusessa | Tiedoston lohko | Vipunen ERP -kohdemoduuli / reitti |
|---|---|---|
| 1. Luo tai kohdista myyntiasiakas | `customer.name`, `customer.idempotencyKey` | `POST /sales-customers` (`sales-customers.mjs`) |
| 2. Tallenna asiakasprofiili | `customer.profile` (`partyType`, `streetAddress`, `postalCode`, `city`, `email`, `phone`, `defaultDeliveryMethod`, `defaultVatCode`, `pricesIncludeVat`) | `PUT /sales-customers/:id/profile` (`split-pilot-partners.mjs` → `saveCustomerProfile`) |
| 3. Luo toistuvan laskutuksen myyntisopimus (luonnos) | `contract` (`contractDomain: "sales"`, `title`, `startsOn`, `endsOn`, `firstPeriod`, `frequencyMonths: 1 \| 12`, `dueDays: 14`, `lines[]`) | `POST /contracts` (`split-pilot-era3-routes.mjs` + `split-pilot-contract-domain.mjs` → numero `MS-YYYY-NNNN` & pysyvä viite) |
| 4. Valmistele sähköinen allekirjoitus | `netvisorSign` (`externalDocumentName`, `defaultSignatureType: "strong"`, `signers[0]` jossa `recipientKind: "external"`, `name`, `email`, `sms`) | `split-pilot-netvisor-sign.mjs` (vahva tunnistautuminen Netvisor Signissa — **ei henkilötunnusta verkkolomakkeella**) |
| 5. Aloita laskutus allekirjoituksen jälkeen | `billingActivation` (`startBillingAfterSignature: true`, `frequencyMonths`, `firstPeriod`) | Sopimus aktivoidaan allekirjoitetun PDF:n vahvistuksen jälkeen → `contracts/schedules/run-due` |

## Huomio ALV-koodista (liikuntapalvelut 13,5 %)

- Suomessa kuntosalipalvelujen alennettu ALV-kanta 1.1.2026 alkaen on **13,5 %** (Vipusen `vat-codes.mjs`: `STANDARD_135`).
- Hinnat 1.1.2027 alkaen (sis. ALV 13,5 %):
  - Aurinkolinnan asukas/osakas: `15,00 €/kk` (`netCents: 1322`, `vatCents: 178`) tai `150,00 €/vuosi` (`netCents: 13216`, `vatCents: 1784`)
  - Kruunun alueen asukas: `19,00 €/kk` (`netCents: 1674`, `vatCents: 226`) tai `190,00 €/vuosi` (`netCents: 16740`, `vatCents: 2260`)
- **Tarkistus Vipusen puolella:** Build 214:n `split-pilot-era3-routes.mjs`-tiedostossa funktio `checkContractVat()` salli sopimusriveille vain `EXEMPT`, `EXEMPT_NO_DEDUCTION` ja `STANDARD_255`. Mikäli Build 218 ei vielä salli `STANDARD_135`-koodia sopimusriveillä, se tulee lisätä `checkContractVat()`-sallittuihin koodeihin Vipusessa.

## Tuotantotoimitustavat

1. **Automaattinen pilvitoimitus (suositeltu):** Verkkolomake lähettää HTTPS POST -pyynnön pieneen Google Cloud Run -päätepisteeseen (roskapostisuojaus + validointi), joka tallentaa `.json`-tiedoston yksityiseen GCS-ämpäriin tai lähettää sen suoraan Vipusen tuontijonoon.
2. **Sähköpostiliite / käsin tuonti:** Sama taustapalvelu lähettää `.json`-tiedoston liitteenä Room4u:n sähköpostiin, josta se raahataan Vipusen tuontiin.
