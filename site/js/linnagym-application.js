/* ==========================================================================
   Nastolan Aurinkolinna — LinnaGym asiakashakemus (Room4u Oy -> Vipunen ERP)
   Tuottaa rakenteisen vipunen-linnagym-application-v1 JSON-tiedoston,
   jonka kentät vastaavat suoraan Vipunen ERP:n rajapintoja:
   - sales-customers + cloud_customer_profiles
   - contracts (contractDomain: "sales", frequencyMonths: 1 | 12)
   - netvisor-sign (external signer, signatureType: "strong")
   Hinnasto 1.1.2027 alkaen (sis. ALV 13,5 % liikuntapalvelu / STANDARD_135):
   - Aurinkolinnan asukas/osakas: 15 €/kk tai 150 €/vuosi (käytännössä kaksi ilmaista kuukautta vuodessa)
   - Kruunun alueen asukas:       19 €/kk tai 190 €/vuosi (käytännössä kaksi ilmaista kuukautta vuodessa)
   ========================================================================== */

(() => {
  const app = document.getElementById('linnagym-application-app');
  if (!app) return;

  const VAT_CODE = 'STANDARD_135';
  const VAT_RATE_LABEL = '13,5 %';
  const DEFAULT_DUE_DAYS = 14;
  const DEFAULT_SALES_ACCOUNT = '3000';

  const PLANS = {
    resident: {
      tier: 'aurinkolinna_resident',
      tierLabel: 'Aurinkolinnan asukas / osakas',
      customerGroup: 'LinnaGym - Aurinkolinna',
      monthly: {
        frequencyMonths: 1,
        unit: 'kk',
        cycleLabel: 'Kuukausilaskutus (1 kk)',
        grossCents: 1500,
        netCents: 1322,
        vatCents: 178,
        lineLabel: 'LinnaGym-jäsenyys — Aurinkolinnan asukas/osakas (kk)'
      },
      annual: {
        frequencyMonths: 12,
        unit: 'vuosi',
        cycleLabel: 'Vuosilaskutus (12 kk — käytännössä kaksi ilmaista kuukautta vuodessa)',
        grossCents: 15000,
        netCents: 13216,
        vatCents: 1784,
        lineLabel: 'LinnaGym-jäsenyys — Aurinkolinnan asukas/osakas (vuosi)'
      }
    },
    kruunu: {
      tier: 'kruunu_neighbor',
      tierLabel: 'Kruunun alueen asukas',
      customerGroup: 'LinnaGym - Kruunu',
      monthly: {
        frequencyMonths: 1,
        unit: 'kk',
        cycleLabel: 'Kuukausilaskutus (1 kk)',
        grossCents: 1900,
        netCents: 1674,
        vatCents: 226,
        lineLabel: 'LinnaGym-jäsenyys — Kruunun alueen asukas (kk)'
      },
      annual: {
        frequencyMonths: 12,
        unit: 'vuosi',
        cycleLabel: 'Vuosilaskutus (12 kk — käytännössä kaksi ilmaista kuukautta vuodessa)',
        grossCents: 19000,
        netCents: 16740,
        vatCents: 2260,
        lineLabel: 'LinnaGym-jäsenyys — Kruunun alueen asukas (vuosi)'
      }
    }
  };

  const DELIVERY_LABELS = {
    email: 'Sähköpostilasku',
    einvoice: 'Verkkolasku (OVT/EIA)',
    print: 'Paperilasku postiosoitteeseen'
  };

  const form = document.getElementById('linnagym-application-form');
  const tierInputs = [...app.querySelectorAll('input[name="asiakasryhma"]')];
  const cycleInputs = [...app.querySelectorAll('input[name="laskutusjakso"]')];
  const startInput = document.getElementById('gym-start-date');
  const deliverySelect = document.getElementById('gym-delivery');
  const partySelect = document.getElementById('gym-party-type');
  const businessFields = document.getElementById('gym-business-fields');
  const einvoiceFields = document.getElementById('gym-einvoice-fields');
  const businessNameInput = document.getElementById('gym-business-name');
  const businessIdInput = document.getElementById('gym-business-id');
  const einvoiceAddrInput = document.getElementById('gym-einvoice-address');
  const einvoiceOpInput = document.getElementById('gym-einvoice-operator');

  const summaryTierEl = document.getElementById('gym-summary-tier');
  const summaryCycleEl = document.getElementById('gym-summary-cycle');
  const summaryStartEl = document.getElementById('gym-summary-start');
  const summaryPeriodEl = document.getElementById('gym-summary-period');
  const summaryDeliveryEl = document.getElementById('gym-summary-delivery');
  const summaryLinesEl = document.getElementById('gym-summary-lines');
  const summaryTotalEl = document.getElementById('gym-summary-total');

  const confirmDialog = document.getElementById('gym-confirm-dialog');
  const confirmBody = document.getElementById('gym-confirm-body');
  const confirmClose = document.getElementById('gym-confirm-close');

  const eurFmt = new Intl.NumberFormat('fi-FI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function formatCents(cents) {
    return `${eurFmt.format(cents / 100)} €`;
  }

  function cleanStr(raw, maxLen = 160) {
    return String(raw || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function normalizePhone(raw) {
    const cleaned = cleanStr(raw, 40).replace(/[^\d+]/g, '');
    if (cleaned.startsWith('0') && cleaned.length >= 9) {
      return `+358${cleaned.slice(1)}`;
    }
    return cleaned || cleanStr(raw, 40);
  }

  function toIsoDateLocal(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatFinnishIsoDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    return `${d}.${m}.${y}`;
  }

  function getSelectedTierKey() {
    const checked = tierInputs.find((i) => i.checked);
    return checked && PLANS[checked.value] ? checked.value : 'resident';
  }

  function getSelectedCycleKey() {
    const checked = cycleInputs.find((i) => i.checked);
    return checked && (checked.value === 'monthly' || checked.value === 'annual')
      ? checked.value
      : 'monthly';
  }

  function initDates() {
    const today = new Date();
    const todayIso = toIsoDateLocal(today);
    const defaultStart = todayIso < '2027-01-01' ? '2027-01-01' : todayIso;
    if (startInput) {
      startInput.min = todayIso;
      if (!startInput.value) startInput.value = defaultStart;
    }
  }

  function syncConditionalFields() {
    const isBusiness = partySelect?.value === 'business';
    const isEinvoice = deliverySelect?.value === 'einvoice';

    if (businessFields) businessFields.hidden = !isBusiness;
    if (businessNameInput) businessNameInput.required = isBusiness;
    if (businessIdInput) businessIdInput.required = isBusiness;

    if (einvoiceFields) einvoiceFields.hidden = !isEinvoice;
    if (einvoiceAddrInput) einvoiceAddrInput.required = isEinvoice;
  }

  function updateSummary() {
    const tierKey = getSelectedTierKey();
    const cycleKey = getSelectedCycleKey();
    const tierCfg = PLANS[tierKey];
    const plan = tierCfg[cycleKey];
    const startsOn = startInput?.value || '2027-01-01';
    const firstPeriod = /^\d{4}-\d{2}-\d{2}$/.test(startsOn) ? startsOn.slice(0, 7) : '2027-01';
    const deliveryKey = deliverySelect?.value || 'email';

    if (summaryTierEl) summaryTierEl.textContent = tierCfg.tierLabel;
    if (summaryCycleEl) summaryCycleEl.textContent = plan.cycleLabel;
    if (summaryStartEl) summaryStartEl.textContent = formatFinnishIsoDate(startsOn);
    if (summaryPeriodEl) summaryPeriodEl.textContent = firstPeriod;
    if (summaryDeliveryEl) summaryDeliveryEl.textContent = DELIVERY_LABELS[deliveryKey] || deliveryKey;

    if (summaryLinesEl) {
      summaryLinesEl.innerHTML = '';
      const rows = [
        { label: `Veroton hinta / ${plan.unit}`, val: formatCents(plan.netCents) },
        { label: `ALV ${VAT_RATE_LABEL} (${VAT_CODE})`, val: formatCents(plan.vatCents) },
        { label: 'Maksuehto', val: `${DEFAULT_DUE_DAYS} pv netto` }
      ];
      for (const row of rows) {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = row.label;
        const strong = document.createElement('strong');
        strong.textContent = row.val;
        li.append(span, strong);
        summaryLinesEl.appendChild(li);
      }
    }

    if (summaryTotalEl) {
      summaryTotalEl.textContent = `${formatCents(plan.grossCents)} / ${plan.unit}`;
    }
  }

  function buildVipunenPayload() {
    const data = new FormData(form);
    const tierKey = getSelectedTierKey();
    const cycleKey = getSelectedCycleKey();
    const tierCfg = PLANS[tierKey];
    const plan = tierCfg[cycleKey];

    const firstName = cleanStr(data.get('etunimi'), 80);
    const lastName = cleanStr(data.get('sukunimi'), 80);
    const personFullName = cleanStr(`${firstName} ${lastName}`, 160);
    const partyType = partySelect?.value === 'business' ? 'business' : 'individual';
    const businessName = partyType === 'business' ? cleanStr(data.get('yritys'), 160) : null;
    const businessId = partyType === 'business' ? cleanStr(data.get('ytunnus'), 32) || null : null;
    const customerName = businessName || personFullName;

    const email = cleanStr(data.get('sahkoposti'), 160).toLowerCase();
    const phone = normalizePhone(data.get('puhelin'));
    const streetAddress = cleanStr(data.get('katuosoite'), 180);
    const postalCode = cleanStr(data.get('postinumero'), 20).replace(/\s+/g, '');
    const city = cleanStr(data.get('postitoimipaikka'), 80);
    const apartment = cleanStr(data.get('asunto'), 40) || null;

    const deliveryMethod = ['email', 'einvoice', 'print'].includes(String(data.get('laskutustapa')))
      ? String(data.get('laskutustapa'))
      : 'email';
    const einvoiceAddress =
      deliveryMethod === 'einvoice' ? cleanStr(data.get('verkkolaskuosoite'), 80).replace(/\s+/g, '') || null : null;
    const einvoiceOperator =
      deliveryMethod === 'einvoice' ? cleanStr(data.get('valittajatunnus'), 64) || null : null;

    const startsOn = cleanStr(data.get('alkamispaiva'), 10) || '2027-01-01';
    const firstPeriod = startsOn.slice(0, 7);
    const extraNotes = cleanStr(data.get('lisatiedot'), 600) || null;

    const now = new Date();
    const dateStamp = toIsoDateLocal(now).replace(/-/g, '');
    const rand = String(Math.floor(100000 + Math.random() * 900000));
    const applicationId = `LG-${dateStamp}-${rand}`;

    const fullStreet = apartment && !streetAddress.toLowerCase().includes(apartment.toLowerCase())
      ? `${streetAddress}, ${apartment}`
      : streetAddress;

    const notesParts = [
      `LinnaGym-asiakashakemus ${applicationId}`,
      `Käyttäjä: ${personFullName}`,
      apartment ? `Asunto: ${apartment}` : null,
      extraNotes ? `Lisätiedot: ${extraNotes}` : null
    ].filter(Boolean);

    const cycleShort = cycleKey === 'annual' ? 'vuosimaksu' : 'kuukausimaksu';

    return {
      schema: 'vipunen-linnagym-application-v1',
      schemaVersion: 1,
      source: 'nastolanaurinkolinna.fi/linnagym',
      targetCompany: {
        name: 'Room4u Oy'
      },
      applicationId,
      idempotencyKey: `linnagym-app:${applicationId}`,
      createdAt: now.toISOString(),
      membership: {
        billingCycle: cycleKey,
        tier: tierCfg.tier,
        tierLabel: tierCfg.tierLabel,
        apartment,
        priceEffectiveFrom: '2027-01-01',
        priceChangeRightsReserved: true,
        priceNotice: 'Hinnat ovat voimassa 1.1.2027 alkaen. LinnaGym pidättää oikeuden hinnanmuutoksiin.'
      },
      customer: {
        name: customerName,
        firstName,
        lastName,
        idempotencyKey: `linnagym-cust:${applicationId}`,
        profile: {
          partyType,
          businessId,
          country: 'FI',
          language: 'fi',
          customerGroup: tierCfg.customerGroup,
          streetAddress: fullStreet,
          postalCode,
          city,
          email,
          phone,
          defaultPaymentTermDays: DEFAULT_DUE_DAYS,
          defaultCurrency: 'EUR',
          defaultDeliveryMethod: deliveryMethod,
          einvoiceAddress,
          einvoiceOperator,
          defaultVatCode: VAT_CODE,
          pricesIncludeVat: 1,
          notes: notesParts.join(' · ')
        }
      },
      contract: {
        contractDomain: 'sales',
        customer: customerName,
        title: `LinnaGym-jäsenyys (${tierCfg.tierLabel}, ${cycleShort})`,
        startsOn,
        endsOn: null,
        firstPeriod,
        frequencyMonths: plan.frequencyMonths,
        dueDays: DEFAULT_DUE_DAYS,
        defaultDeliveryMethod: deliveryMethod,
        notes: notesParts.join(' · '),
        lines: [
          {
            label: plan.lineLabel,
            quantity: 1,
            unit: plan.unit,
            unitPriceCents: plan.netCents,
            netCents: plan.netCents,
            vatCents: plan.vatCents,
            grossCents: plan.grossCents,
            vatCode: VAT_CODE,
            priceIncludesVat: true,
            salesAccount: DEFAULT_SALES_ACCOUNT,
            indexable: false
          }
        ]
      },
      netvisorSign: {
        externalDocumentName: `LinnaGym-jäsensopimus — ${personFullName}`,
        defaultLanguage: 'fi',
        defaultSignatureType: 'strong',
        invitationMessage:
          'Tervetuloa LinnaGymiin! Allekirjoita jäsensopimus sähköisesti, jonka jälkeen kulkuoikeus ja laskutus aktivoidaan.',
        signers: [
          {
            recipientKind: 'external',
            name: personFullName,
            email,
            sms: phone,
            sendEmail: true,
            sendSms: false,
            role: 'customer',
            signatureType: 'strong',
            language: 'fi'
          }
        ]
      },
      billingActivation: {
        startBillingAfterSignature: true,
        scheduleMode: 'recurring_contract',
        frequencyMonths: plan.frequencyMonths,
        firstPeriod,
        dueDays: DEFAULT_DUE_DAYS
      }
    };
  }

  function downloadJsonFile(filename, payloadObj) {
    const jsonText = JSON.stringify(payloadObj, null, 2) + '\n';
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  tierInputs.forEach((el) => el.addEventListener('change', updateSummary));
  cycleInputs.forEach((el) => el.addEventListener('change', updateSummary));
  startInput?.addEventListener('change', updateSummary);
  deliverySelect?.addEventListener('change', () => {
    syncConditionalFields();
    updateSummary();
  });
  partySelect?.addEventListener('change', () => {
    syncConditionalFields();
    updateSummary();
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      firstInvalid?.focus();
      return;
    }

    const payload = buildVipunenPayload();
    const filename = `linnagym-hakemus-${payload.applicationId}.json`;
    const jsonText = JSON.stringify(payload, null, 2);
    const line = payload.contract.lines[0];

    confirmBody.innerHTML = '';

    const pTitle = document.createElement('p');
    const strongTitle = document.createElement('strong');
    strongTitle.textContent = `Asiakashakemus muodostettu (${payload.applicationId})`;
    pTitle.appendChild(strongTitle);

    const pLead = document.createElement('p');
    pLead.textContent =
      `Kiitos, ${payload.customer.firstName}! Hakemuksen tiedot ovat valmiina Vipunen ERP -tuontimuodossa sopimuksen luontia, sähköistä allekirjoitusta (Netvisor Sign) ja laskutuksen aloitusta varten.`;

    const summaryBox = document.createElement('pre');
    summaryBox.className = 'vipunen-summary-pre';
    summaryBox.textContent = [
      `Asiakas: ${payload.customer.name} (${payload.customer.profile.email})`,
      `Osoite: ${payload.customer.profile.streetAddress}, ${payload.customer.profile.postalCode} ${payload.customer.profile.city}`,
      `Sopimus: ${payload.contract.title}`,
      `Alkamispäivä: ${formatFinnishIsoDate(payload.contract.startsOn)} (1. jakso ${payload.contract.firstPeriod})`,
      `Hinta: ${formatCents(line.grossCents)} / ${line.unit} (sis. ALV ${VAT_RATE_LABEL}, netto ${formatCents(line.netCents)} — voimassa 1.1.2027 alk., oikeus hinnanmuutoksiin pidätetään)`,
      `Laskutus: ${DELIVERY_LABELS[payload.contract.defaultDeliveryMethod] || payload.contract.defaultDeliveryMethod}, maksuehto ${payload.contract.dueDays} pv`,
      `Allekirjoittaja: ${payload.netvisorSign.signers[0].name} (vahva sähköinen allekirjoitus)`
    ].join('\n');

    const actions = document.createElement('div');
    actions.className = 'btn-group mt-2';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn--primary';
    dlBtn.textContent = 'Lataa Vipunen-tiedosto (.json)';
    dlBtn.addEventListener('click', () => downloadJsonFile(filename, payload));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn--outline';
    copyBtn.textContent = 'Kopioi JSON';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(jsonText);
        copyBtn.textContent = 'Kopioitu!';
        setTimeout(() => {
          copyBtn.textContent = 'Kopioi JSON';
        }, 2000);
      } catch {
        copyBtn.textContent = 'Kopiointi ei tuettu';
      }
    });

    actions.append(dlBtn, copyBtn);

    const details = document.createElement('details');
    details.className = 'vipunen-json-details';
    const summaryEl = document.createElement('summary');
    summaryEl.textContent = `Näytä Vipunen ERP -tiedoston sisältö (${filename})`;
    const codePre = document.createElement('pre');
    codePre.className = 'vipunen-json-pre';
    codePre.textContent = jsonText;
    details.append(summaryEl, codePre);

    const pNote = document.createElement('p');
    pNote.className = 'text-muted mt-2';
    pNote.textContent =
      'Esikatselutila: voit ladata ja tarkastella Vipuseen luettavaa JSON-tiedostoa heti tästä. Tuotantoversiossa tiedosto toimitetaan automaattisesti Room4u Oy:lle / Vipuseen ilman että asiakas näkee teknistä tiedostoa.';

    confirmBody.append(pTitle, pLead, summaryBox, actions, details, pNote);
    confirmDialog.showModal();
  });

  confirmClose?.addEventListener('click', () => confirmDialog.close());
  confirmDialog?.addEventListener('click', (event) => {
    if (event.target === confirmDialog) confirmDialog.close();
  });

  initDates();
  syncConditionalFields();
  updateSummary();
})();
