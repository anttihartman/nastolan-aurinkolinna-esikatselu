# Nastolan Aurinkolinna — Uudistettu verkkosivusto (Esikatseluversio)

Kevyt, nopea ja saavutettava verkkosivusto **Asunto Oy Nastolan Aurinkolalle** (*Nastolan Aurinkolinna*) sekä linnassa toimiville yrityksille (**Room4u Oy:n LinnaGym** ja **vuokrattava saunaosasto** sekä **hieroja Minna Halme**).

Sivusto on toteutettu puhtaalla modernilla HTML:llä, CSS:llä ja JavaScriptillä ilman raskaita riippuvuuksia tai tietoturvapäivitysruljanssia — se on heti valmis paikalliseen esikatseluun ja myöhemmin julkaistavaksi suoraan **Firebase Hostingiin** tai **Google Cloud Runiin (`europe-north1`, Hamina)**.

## Sivuston rakenne (`site/`)
- `site/index.html` — Etusivu (taloyhtiön esittely, palkinnot, LinnaGym, saunaosasto, muut palvelut, historia ja yhteystiedot)
- `site/linnagym.html` — Room4u Oy:n LinnaGym (aukioloajat, Oviku-mobiiliavain, hinnasto, laiteluettelo, UKK, liittymislomake)
- `site/sauna.html` — Room4u Oy:n vuokrattava saunaosasto (jopa 12 hlö, varustelu, poreallas, UKK, varaustiedustelu)
- `site/historia.html` — 100-vuotinen historia arkistokuvineen, yhteistilat ja Kruunun asuinalue
- `site/galleria.html` — Kuvagalleria suurennustoiminnolla (`<dialog>` lightbox)
- `site/images/` — Oikeat valokuvat ja logot kopioituna nykyiseltä `nastolanaurinkolinna.fi`-sivustolta

## Paikallinen esikatselu
Käynnistä kevyt esikatselupalvelin projektikansiossa:

```powershell
node dev-server.mjs
```

Avaa selaimessa: `http://localhost:4321/`

## Ennen julkaisua huomioitavaa
1. **Saunaosaston oikeat kuvat:** Korvaa tiedosto `site/images/saunaosasto-esikatselu.jpg` Room4u Oy:n oikeilla sauna- ja poreallaskuvilla (ja poista kuvatekstin havainnekuvamaininta).
2. **Esikatselupalkki:** Poista `<div class="preview-ribbon">...</div>` HTML-tiedostojen alusta ennen tuotantojulkaisua.
3. **Lomakkeiden kytkentä & hinnat:** Tarkista LinnaGymin ja saunaosaston ajantasaiset hinnat/varauslinkit (esim. SaunaOnline / Room4u sähköposti) ja kytke lomakkeet joko suoraan varauslinkkeihin tai kevyeen sähköpostipalveluun / Cloud Run -rajapintaan.

## Myöhempi julkaisu Google Cloudiin
### Vaihtoehto A: Firebase Hosting (suositus staattiselle sivustolle)
`firebase.json` on jo valmiina (`cleanUrls` + `301`-uudelleenohjaukset vanhoista WordPress-osoitteista):
```bash
npx firebase-tools login
npx firebase-tools init hosting
npx firebase-tools deploy --only hosting
```

### Vaihtoehto B: Google Cloud Run (`europe-north1`, Hamina)
`Dockerfile` ja `nginx.conf.template` ovat valmiina:
```bash
gcloud run deploy nastolan-aurinkolinna --source . --region europe-north1 --allow-unauthenticated
```
