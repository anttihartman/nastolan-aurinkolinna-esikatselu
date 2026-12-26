/* ==========================================================================
   Nastolan Aurinkolinna — Saunaosaston suoravaraus (Room4u Oy)
   Muokkaa alla olevat hinnat ja kalenteriasetukset täsmälleen Room4u:n
   suoravaraushinnaston mukaisiksi ennen lopullista julkaisua.
   ========================================================================== */

(() => {
  const widget = document.getElementById('sauna-booking-app');
  if (!widget) return;

  // Keskitetty hinnasto ja säännöt (helppo päivittää yhdestä paikasta!)
  const SAUNA_CONFIG = {
    openHour: 8,
    closeHour: 24,
    minLeadHours: 24,
    maxGuests: 12,
    weekday: {
      minHours: 2,
      basePrice: 99,     // Alkaen 99 € (2 h arkisin ma–to) — muokkaa tarkka hinta
      extraHourPrice: 35 // Lisätunti arkisin — muokkaa tarkka hinta
    },
    weekend: {
      minHours: 4,
      basePrice: 189,    // Esimerkkihinta 4 h pe–su — muokkaa tarkka hinta
      extraHourPrice: 40 // Lisätunti pe–su — muokkaa tarkka hinta
    },
    addons: {
      jacuzziPrice: 80,        // Poreallas (esimerkkihinta)
      towelPrice: 5,           // Pyyhevuokra / kpl (esimerkkihinta)
      flexCancelPrice: 25,     // Muutos- ja peruutusturva (yli 21 pv ennen)
      flexCancelMinDays: 21,
      mediaRoomPrice: 60       // Mediahuone (150" elokuvateatteri / päivä)
    }
  };

  // Esimerkkivaraukset esikatselukalenteriin (korvataan oikealla Google Calendar / iCal -synkronoinnilla)
  const DEMO_BOOKED_OFFSETS = [3, 6, 10, 14, 20];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const minBookableDate = new Date(today);
  minBookableDate.setDate(today.getDate() + 2); // Vähintään 24 h ennakkovaraus -> aikaisintaan ylihuomenna tai huomenna myöhään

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

  // DOM references
  const monthLabelEl = document.getElementById('cal-month-label');
  const prevBtn = document.getElementById('cal-prev');
  const nextBtn = document.getElementById('cal-next');
  const daysGrid = document.getElementById('cal-days');
  const selectedDayInfo = document.getElementById('selected-day-info');

  const startSelect = document.getElementById('booking-start');
  const durationSelect = document.getElementById('booking-duration');
  const guestsSelect = document.getElementById('booking-guests');

  const jacuzziCheck = document.getElementById('addon-jacuzzi');
  const mediaCheck = document.getElementById('addon-media');
  const flexCheck = document.getElementById('addon-flex');
  const flexNote = document.getElementById('addon-flex-note');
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

  function toIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isWeekendDay(d) {
    const dow = d.getDay(); // 0=Su, 5=Pe, 6=La
    return dow === 5 || dow === 6 || dow === 0;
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

  function daysUntil(d) {
    return Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  function renderCalendar() {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const monthName = new Intl.DateTimeFormat('fi-FI', {
      month: 'long',
      year: 'numeric'
    }).format(firstOfMonth);
    monthLabelEl.textContent = monthName;

    // Prevent navigating before current month
    const isCurrentMonth =
      viewYear === today.getFullYear() && viewMonth === today.getMonth();
    prevBtn.disabled = isCurrentMonth;

    // Limit preview browsing to 6 months ahead
    const maxMonth = new Date(today.getFullYear(), today.getMonth() + 6, 1);
    nextBtn.disabled = firstOfMonth >= maxMonth;

    daysGrid.innerHTML = '';

    // Monday-first offset (Mon=0 .. Sun=6)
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
      const isWeekend = isWeekendDay(cellDate);
      const isSelected = iso === selectedIso;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      if (isWeekend) btn.classList.add('cal-day--weekend');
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
        tag.textContent = isWeekend ? `${SAUNA_CONFIG.weekend.basePrice}€` : `${SAUNA_CONFIG.weekday.basePrice}€`;
      }
      btn.appendChild(tag);

      const statusLabel = isTooSoon
        ? 'ei varattavissa'
        : isBooked
        ? 'varattu'
        : isWeekend
        ? `vapaa, viikonloppu alkaen ${SAUNA_CONFIG.weekend.basePrice} euroa`
        : `vapaa, arkipäivä alkaen ${SAUNA_CONFIG.weekday.basePrice} euroa`;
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
    const weekend = isWeekendDay(selectedDate);
    const rules = weekend ? SAUNA_CONFIG.weekend : SAUNA_CONFIG.weekday;
    const prevStart = Number(startSelect.value) || (weekend ? 17 : 18);

    const maxStart = SAUNA_CONFIG.closeHour - rules.minHours;
    startSelect.innerHTML = '';
    let validStart = prevStart;
    if (validStart < SAUNA_CONFIG.openHour || validStart > maxStart) {
      validStart = Math.min(weekend ? 17 : 18, maxStart);
    }

    for (let h = SAUNA_CONFIG.openHour; h <= maxStart; h++) {
      const opt = document.createElement('option');
      opt.value = String(h);
      opt.textContent = `klo ${String(h).padStart(2, '0')}.00`;
      if (h === validStart) opt.selected = true;
      startSelect.appendChild(opt);
    }

    populateDurationOptions();

    const dayTypeLabel = weekend
      ? `Viikonloppu (Pe–Su) — minimivaraus ${rules.minHours} h`
      : `Arkipäivä (Ma–To) — minimivaraus ${rules.minHours} h`;
    selectedDayInfo.textContent = `Valittu: ${formatFinnishDate(selectedDate)} · ${dayTypeLabel}`;

    // Flex cancellation is available only when >= 21 days in advance (matches SaunaOnline rule)
    const leadDays = daysUntil(selectedDate);
    const flexAllowed = leadDays >= SAUNA_CONFIG.addons.flexCancelMinDays;
    flexCheck.disabled = !flexAllowed;
    if (!flexAllowed) {
      flexCheck.checked = false;
      flexNote.textContent = `Saatavilla kun varaukseen on vähintään ${SAUNA_CONFIG.addons.flexCancelMinDays} vrk (nyt ${leadDays} vrk).`;
    } else {
      flexNote.textContent = 'Mahdollistaa varauksen maksuttoman siirron tai peruutuksen ehtojen mukaisesti.';
    }
  }

  function populateDurationOptions() {
    const weekend = isWeekendDay(selectedDate);
    const rules = weekend ? SAUNA_CONFIG.weekend : SAUNA_CONFIG.weekday;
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

  function calculatePricing() {
    const weekend = isWeekendDay(selectedDate);
    const rules = weekend ? SAUNA_CONFIG.weekend : SAUNA_CONFIG.weekday;
    const startH = Number(startSelect.value);
    const dur = Number(durationSelect.value);
    const extraHours = Math.max(0, dur - rules.minHours);

    const lines = [];
    const baseLabel = weekend
      ? `Saunaosasto, viikonloppu (${rules.minHours} h)`
      : `Saunaosasto, arkipäivä (${rules.minHours} h)`;
    lines.push({ label: baseLabel, amount: rules.basePrice });

    if (extraHours > 0) {
      lines.push({
        label: `Lisätunnit (${extraHours} × ${rules.extraHourPrice} €)`,
        amount: extraHours * rules.extraHourPrice
      });
    }

    if (jacuzziCheck.checked) {
      lines.push({ label: 'Poreallas (lämmitettynä)', amount: SAUNA_CONFIG.addons.jacuzziPrice });
    }

    if (towelCount > 0) {
      lines.push({
        label: `Pyyhevuokra (${towelCount} × ${SAUNA_CONFIG.addons.towelPrice} €)`,
        amount: towelCount * SAUNA_CONFIG.addons.towelPrice
      });
    }

    if (flexCheck.checked && !flexCheck.disabled) {
      lines.push({ label: 'Muutos- ja peruutusturva', amount: SAUNA_CONFIG.addons.flexCancelPrice });
    }

    if (mediaCheck.checked) {
      lines.push({ label: 'Mediahuone (150″ elokuvateatteri)', amount: SAUNA_CONFIG.addons.mediaRoomPrice });
    }

    const total = lines.reduce((sum, item) => sum + item.amount, 0);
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
      valSpan.textContent = `${line.amount} €`;
      li.append(nameSpan, valSpan);
      summaryLinesEl.appendChild(li);
    }

    summaryTotalEl.textContent = `${calc.total} €`;
  }

  // Event listeners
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
  mediaCheck.addEventListener('change', updateSummary);
  flexCheck.addEventListener('change', updateSummary);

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

  // Form submission (preview confirmation dialog)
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
    const payment = String(data.get('maksutapa') || '');
    const refCode = 'AL-' + Math.floor(100000 + Math.random() * 900000);

    const linesText = calc.lines.map((l) => `${l.label}: ${l.amount} €`).join('\n');

    confirmBody.innerHTML = '';
    const p1 = document.createElement('p');
    p1.innerHTML = `<strong>Esikatselun varausvahvistus (${refCode})</strong>`;
    const p2 = document.createElement('p');
    p2.textContent = `Kiitos, ${name}! Valittu aika: ${summaryDateEl.textContent} ${summaryTimeEl.textContent} (${guestsSelect.value} hlö).`;

    const pre = document.createElement('pre');
    pre.style.cssText = 'background: var(--bg-stone); padding: 0.9rem 1rem; border-radius: 8px; font-family: inherit; white-space: pre-wrap; margin: 1rem 0;';
    pre.textContent = `${linesText}\n---\nYhteensä: ${calc.total} € (sis. ALV)\nMaksutapa: ${payment}`;

    const p3 = document.createElement('p');
    p3.className = 'text-muted';
    p3.textContent =
      `Tämä on esikatseluversio — varausta ei ole vielä tallennettu kalenteriin eikä sähköpostia (${email}) ole lähetetty. ` +
      'Tuotantoversiossa tähän kytketään Google-kalenterin / SaunaOnlinen synkronointi sekä valitsemasi maksutapa (Stripe / Paytrail / lasku).';

    confirmBody.append(p1, p2, pre, p3);
    confirmDialog.showModal();
  });

  confirmClose?.addEventListener('click', () => confirmDialog.close());
  confirmDialog?.addEventListener('click', (event) => {
    if (event.target === confirmDialog) confirmDialog.close();
  });

  // Initial render
  towelMinus.disabled = true;
  renderCalendar();
  populateTimeOptions();
  updateSummary();
})();
