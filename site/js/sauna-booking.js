/* ==========================================================================
   Nastolan Aurinkolinna — Saunaosaston suoravaraus (Room4u Oy)
   Täsmälleen SaunaOnline.fi:n mukainen hinnoittelu (sis. ALV):
   - Su–To: 08–16 min 2 h 100 €, 16–24 min 2 h 150 €, lisätunnit 50 €/h (max 400 €/450 €, koko pv 800 €)
   - Pe–La: 08–16 min 4 h 200 €, 16–24 min 4 h 300 €, lisätunnit 50 €/h (max 400 €/500 €, koko pv 800 €)
   - Lisäpalvelut: Poreallas 150,00 €, Pyyhevuokra 4,99 €/kpl
   ========================================================================== */

(() => {
  const widget = document.getElementById('sauna-booking-app');
  if (!widget) return;

  const SAUNA_CONFIG = {
    openHour: 8,
    closeHour: 24,
    eveningStartHour: 16,
    maxGuests: 12,
    extraHourPrice: 50,
    fullDayCap: 800,
    // Su–To (sunnuntai–torstai): min 2 h
    sunThu: {
      minHours: 2,
      dayBase: 100,
      dayCap: 400,
      eveBase: 150,
      eveCap: 450
    },
    // Pe–La (perjantai–lauantai): min 4 h
    friSat: {
      minHours: 4,
      dayBase: 200,
      dayCap: 400,
      eveBase: 300,
      eveCap: 500
    },
    addons: {
      jacuzziPrice: 150,
      towelPrice: 4.99
    }
  };

  // Esimerkkivaraukset esikatselukalenteriin (oikea saatavuus tarkistetaan Room4u:n vahvistuksessa)
  const DEMO_BOOKED_OFFSETS = [4, 11];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const minBookableDate = new Date(today);
  minBookableDate.setDate(today.getDate() + 2); // Vähintään 24 h ennakkovaraus

  const demoBookedSet = new Set(
    DEMO_BOOKED_OFFSETS.map((offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      return toIsoDate(d);
    })
  );

  let viewYear = minBookableDate.getFullYear();
  let viewMonth = minBookableDate.getMonth();
  let selectedDate = findFirstAvailableDate(minBookableDate);
  let towelCount = 0;

  const monthLabelEl = document.getElementById('cal-month-label');
  const prevBtn = document.getElementById('cal-prev');
  const nextBtn = document.getElementById('cal-next');
  const daysGrid = document.getElementById('cal-days');
  const selectedDayInfo = document.getElementById('selected-day-info');

  const startSelect = document.getElementById('booking-start');
  const durationSelect = document.getElementById('booking-duration');
  const guestsSelect = document.getElementById('booking-guests');

  const jacuzziCheck = document.getElementById('addon-jacuzzi');
  const towelMinus = document.getElementById('towel-minus');
  const towelPlus = document.getElementById('towel-plus');
  const towelVal = document.getElementById('towel-val');

  const summaryDateEl = document.getElementById('summary-date');
  const summaryTimeEl = document.getElementById('summary-time');
  const summaryGuestsEl = document.getElementById('summary-guests');
  const summaryLinesEl = document.getElementById('summary-lines');
  const summaryTotalEl = document.getElementById('summary-total');

  const bookingForm = document.getElementById('sauna-direct-form');
  const confirmDialog = document.getElementById('booking-confirm-dialog');
  const confirmBody = document.getElementById('booking-confirm-body');
  const confirmClose = document.getElementById('booking-confirm-close');

  const eurFormatter = new Intl.NumberFormat('fi-FI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function formatEur(val) {
    const rounded = Math.round(val * 100) / 100;
    if (Number.isInteger(rounded)) return `${rounded} €`;
    return `${eurFormatter.format(rounded)} €`;
  }

  function toIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // SaunaOnlinessa perjantai (5) ja lauantai (6) ovat viikonloppuhinnoiteltuja (min 4 h),
  // sunnuntai (0) – torstai (4) ovat arkihinnoiteltuja (min 2 h).
  function isFriSat(d) {
    const dow = d.getDay();
    return dow === 5 || dow === 6;
  }

  function findFirstAvailableDate(startDate) {
    const d = new Date(startDate);
    for (let i = 0; i < 60; i++) {
      if (!demoBookedSet.has(toIsoDate(d))) return d;
      d.setDate(d.getDate() + 1);
    }
    return new Date(startDate);
  }

  function formatFinnishDate(d) {
    return new Intl.DateTimeFormat('fi-FI', {
      weekday: 'long',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).format(d);
  }

  function renderCalendar() {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
    monthLabelEl.textContent = new Intl.DateTimeFormat('fi-FI', {
      month: 'long',
      year: 'numeric'
    }).format(firstOfMonth);

    const isCurrentMonth =
      viewYear === today.getFullYear() && viewMonth === today.getMonth();
    prevBtn.disabled = isCurrentMonth;

    const maxMonth = new Date(today.getFullYear(), today.getMonth() + 6, 1);
    nextBtn.disabled = firstOfMonth >= maxMonth;

    daysGrid.innerHTML = '';

    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    for (let i = 0; i < startOffset; i++) {
      const spacer = document.createElement('span');
      spacer.setAttribute('aria-hidden', 'true');
      daysGrid.appendChild(spacer);
    }

    const selectedIso = toIsoDate(selectedDate);

    for (let dayNum = 1; dayNum <= lastOfMonth.getDate(); dayNum++) {
      const cellDate = new Date(viewYear, viewMonth, dayNum);
      const iso = toIsoDate(cellDate);
      const isTooSoon = cellDate < minBookableDate;
      const isBooked = !isTooSoon && demoBookedSet.has(iso);
      const weekendRate = isFriSat(cellDate);
      const isSelected = iso === selectedIso;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      if (weekendRate) btn.classList.add('cal-day--weekend');
      if (isTooSoon) {
        btn.classList.add('cal-day--disabled');
        btn.disabled = true;
      } else if (isBooked) {
        btn.classList.add('cal-day--booked');
        btn.disabled = true;
      }
      if (isSelected) {
        btn.classList.add('cal-day--selected');
        btn.setAttribute('aria-pressed', 'true');
      }

      const dayText = document.createElement('span');
      dayText.textContent = String(dayNum);
      btn.appendChild(dayText);

      const tag = document.createElement('span');
      tag.className = 'cal-day__tag';
      if (isBooked) {
        tag.textContent = 'Varattu';
      } else if (!isTooSoon) {
        tag.textContent = weekendRate ? '200€+' : '100€+';
      }
      btn.appendChild(tag);

      const statusLabel = isTooSoon
        ? 'ei varattavissa'
        : isBooked
        ? 'varattu'
        : weekendRate
        ? 'vapaa, pe–la alkaen 200 euroa päivä / 300 euroa ilta'
        : 'vapaa, su–to alkaen 100 euroa päivä / 150 euroa ilta';
      btn.setAttribute('aria-label', `${formatFinnishDate(cellDate)}, ${statusLabel}`);

      if (!btn.disabled) {
        btn.addEventListener('click', () => {
          selectedDate = cellDate;
          renderCalendar();
          populateTimeOptions();
          updateSummary();
        });
      }

      daysGrid.appendChild(btn);
    }
  }

  function populateTimeOptions() {
    const weekendRate = isFriSat(selectedDate);
    const rules = weekendRate ? SAUNA_CONFIG.friSat : SAUNA_CONFIG.sunThu;
    const prevStart = Number(startSelect.value) || (weekendRate ? 17 : 18);

    const maxStart = SAUNA_CONFIG.closeHour - rules.minHours;
    startSelect.innerHTML = '';
    let validStart = prevStart;
    if (validStart < SAUNA_CONFIG.openHour || validStart > maxStart) {
      validStart = Math.min(weekendRate ? 17 : 18, maxStart);
    }

    for (let h = SAUNA_CONFIG.openHour; h <= maxStart; h++) {
      const opt = document.createElement('option');
      opt.value = String(h);
      const periodTag = h < SAUNA_CONFIG.eveningStartHour ? 'päivä' : 'ilta';
      opt.textContent = `klo ${String(h).padStart(2, '0')}.00 (${periodTag})`;
      if (h === validStart) opt.selected = true;
      startSelect.appendChild(opt);
    }

    populateDurationOptions();

    const dayTypeLabel = weekendRate
      ? 'Pe–La (min. 4 h: päivä 08–16 alk. 200 €, ilta 16–24 alk. 300 €)'
      : 'Su–To (min. 2 h: päivä 08–16 alk. 100 €, ilta 16–24 alk. 150 €)';
    selectedDayInfo.textContent = `Valittu: ${formatFinnishDate(selectedDate)} · ${dayTypeLabel}`;
  }

  function populateDurationOptions() {
    const weekendRate = isFriSat(selectedDate);
    const rules = weekendRate ? SAUNA_CONFIG.friSat : SAUNA_CONFIG.sunThu;
    const startH = Number(startSelect.value);
    const maxDur = SAUNA_CONFIG.closeHour - startH;
    const prevDur = Number(durationSelect.value) || rules.minHours;
    const nextDur = Math.max(rules.minHours, Math.min(prevDur, maxDur));

    durationSelect.innerHTML = '';
    for (let dur = rules.minHours; dur <= maxDur; dur++) {
      const endH = startH + dur;
      const opt = document.createElement('option');
      opt.value = String(dur);
      opt.textContent = `${dur} tuntia (${String(startH).padStart(2, '0')}.00–${String(endH).padStart(2, '0')}.00)`;
      if (dur === nextDur) opt.selected = true;
      durationSelect.appendChild(opt);
    }
  }

  function computeVenuePrice(weekendRate, startH, dur) {
    const endH = startH + dur;
    const rules = weekendRate ? SAUNA_CONFIG.friSat : SAUNA_CONFIG.sunThu;
    const extraHours = Math.max(0, dur - rules.minHours);

    // Koko päivä 08–24 (16 h)
    if (startH === SAUNA_CONFIG.openHour && endH === SAUNA_CONFIG.closeHour) {
      return {
        label: 'Saunaosasto, koko päivä (08.00–24.00)',
        base: SAUNA_CONFIG.fullDayCap,
        extraHours: 0,
        extraCost: 0,
        subtotal: SAUNA_CONFIG.fullDayCap
      };
    }

    // Pelkkä päivävuoro (08–16)
    if (endH <= SAUNA_CONFIG.eveningStartHour) {
      const subtotal = Math.min(rules.dayCap, rules.dayBase + extraHours * SAUNA_CONFIG.extraHourPrice);
      const extraCost = subtotal - rules.dayBase;
      return {
        label: `Saunaosasto, päivävuoro (${weekendRate ? 'Pe–La' : 'Su–To'}, min. ${rules.minHours} h)`,
        base: rules.dayBase,
        extraHours,
        extraCost,
        subtotal
      };
    }

    // Pelkkä iltavuoro (16–24)
    if (startH >= SAUNA_CONFIG.eveningStartHour) {
      const subtotal = Math.min(rules.eveCap, rules.eveBase + extraHours * SAUNA_CONFIG.extraHourPrice);
      const extraCost = subtotal - rules.eveBase;
      return {
        label: `Saunaosasto, iltavuoro (${weekendRate ? 'Pe–La' : 'Su–To'}, min. ${rules.minHours} h)`,
        base: rules.eveBase,
        extraHours,
        extraCost,
        subtotal
      };
    }

    // Päivä- ja iltavuoron yli ulottuva varaus (ylittää klo 16.00)
    const raw = rules.eveBase + extraHours * SAUNA_CONFIG.extraHourPrice;
    const subtotal = Math.min(SAUNA_CONFIG.fullDayCap, raw);
    const extraCost = subtotal - rules.eveBase;
    return {
      label: `Saunaosasto, päivä + ilta (${weekendRate ? 'Pe–La' : 'Su–To'}, ${dur} h)`,
      base: rules.eveBase,
      extraHours,
      extraCost,
      subtotal
    };
  }

  function calculatePricing() {
    const weekendRate = isFriSat(selectedDate);
    const startH = Number(startSelect.value);
    const dur = Number(durationSelect.value);
    const venue = computeVenuePrice(weekendRate, startH, dur);

    const lines = [{ label: venue.label, amount: venue.base }];
    if (venue.extraHours > 0 && venue.extraCost > 0) {
      lines.push({
        label: `Lisätunnit (${venue.extraHours} × ${SAUNA_CONFIG.extraHourPrice} €)`,
        amount: venue.extraCost
      });
    }

    if (jacuzziCheck.checked) {
      lines.push({ label: 'Poreallas lämmitettynä', amount: SAUNA_CONFIG.addons.jacuzziPrice });
    }

    if (towelCount > 0) {
      const towelTotal = Math.round(towelCount * SAUNA_CONFIG.addons.towelPrice * 100) / 100;
      lines.push({
        label: `Pyyhevuokra (${towelCount} × 4,99 €)`,
        amount: towelTotal
      });
    }

    const total = Math.round(lines.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
    return { startH, endH: startH + dur, dur, lines, total };
  }

  function updateSummary() {
    const calc = calculatePricing();
    const formattedDate = formatFinnishDate(selectedDate);
    summaryDateEl.textContent = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
    summaryTimeEl.textContent = `klo ${String(calc.startH).padStart(2, '0')}.00–${String(calc.endH).padStart(2, '0')}.00 (${calc.dur} h)`;
    summaryGuestsEl.textContent = `${guestsSelect.value} henkilöä`;

    summaryLinesEl.innerHTML = '';
    for (const line of calc.lines) {
      const li = document.createElement('li');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = line.label;
      const valSpan = document.createElement('strong');
      valSpan.textContent = formatEur(line.amount);
      li.append(nameSpan, valSpan);
      summaryLinesEl.appendChild(li);
    }

    summaryTotalEl.textContent = formatEur(calc.total);
  }

  prevBtn.addEventListener('click', () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    renderCalendar();
  });

  nextBtn.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
  });

  startSelect.addEventListener('change', () => {
    populateDurationOptions();
    updateSummary();
  });

  durationSelect.addEventListener('change', updateSummary);
  guestsSelect.addEventListener('change', updateSummary);
  jacuzziCheck.addEventListener('change', updateSummary);

  towelMinus.addEventListener('click', () => {
    if (towelCount > 0) {
      towelCount -= 1;
      towelVal.textContent = String(towelCount);
      towelMinus.disabled = towelCount === 0;
      towelPlus.disabled = false;
      updateSummary();
    }
  });

  towelPlus.addEventListener('click', () => {
    if (towelCount < SAUNA_CONFIG.maxGuests) {
      towelCount += 1;
      towelVal.textContent = String(towelCount);
      towelMinus.disabled = false;
      towelPlus.disabled = towelCount >= SAUNA_CONFIG.maxGuests;
      updateSummary();
    }
  });

  bookingForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!bookingForm.reportValidity()) {
      const firstInvalid = bookingForm.querySelector(':invalid');
      firstInvalid?.focus();
      return;
    }

    const calc = calculatePricing();
    const data = new FormData(bookingForm);
    const name = String(data.get('nimi') || '').trim();
    const email = String(data.get('sahkoposti') || '').trim();
    const billing = String(data.get('laskutustiedot') || '').trim();
    const refCode = 'AL-' + Math.floor(100000 + Math.random() * 900000);

    const linesText = calc.lines.map((l) => `${l.label}: ${formatEur(l.amount)}`).join('\n');
    const billingLine = billing ? `\nLaskutustiedot: ${billing}` : '\nLaskutus: sähköpostilasku';

    confirmBody.innerHTML = '';
    const p1 = document.createElement('p');
    p1.innerHTML = `<strong>Varauspyynnön esikatselu (${refCode})</strong>`;
    const p2 = document.createElement('p');
    p2.textContent = `Kiitos, ${name}! Valittu aika: ${summaryDateEl.textContent} ${summaryTimeEl.textContent} (${guestsSelect.value} hlö).`;

    const pre = document.createElement('pre');
    pre.style.cssText = 'background: var(--bg-stone); padding: 0.9rem 1rem; border-radius: 8px; font-family: inherit; white-space: pre-wrap; margin: 1rem 0;';
    pre.textContent = `${linesText}\n---\nYhteensä: ${formatEur(calc.total)} (sis. ALV)${billingLine}`;

    const p3 = document.createElement('p');
    p3.className = 'text-muted';
    p3.textContent =
      `Tuotantoversiossa tämä varauspyyntö lähtee sähköpostilla suoraan Room4u Oy:lle, joka tarkistaa saatavuuden, sulkee ajan SaunaOnlinesta ja lähettää laskun osoitteeseen ${email}. (Esikatselutilassa sähköpostia ei vielä lähetetä.)`;

    confirmBody.append(p1, p2, pre, p3);
    confirmDialog.showModal();
  });

  confirmClose?.addEventListener('click', () => confirmDialog.close());
  confirmDialog?.addEventListener('click', (event) => {
    if (event.target === confirmDialog) confirmDialog.close();
  });

  towelMinus.disabled = true;
  renderCalendar();
  populateTimeOptions();
  updateSummary();
})();
