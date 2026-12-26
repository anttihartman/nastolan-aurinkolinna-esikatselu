/* ==========================================================================
   Nastolan Aurinkolinna — Progressive Enhancement Interactions
   - Native <dialog> mobile navigation drawer (scroll-snap + fallbacks)
   - Native <dialog> gallery lightbox
   - Accessible form validation synced with :user-invalid & aria-invalid
   ========================================================================== */

(() => {
  /* ------------------------------------------------------------------------
     1. Mobile Navigation Drawer (<dialog> + scroll-snap + fallbacks)
     ------------------------------------------------------------------------ */
  const drawer = document.getElementById('nav-drawer');
  const openBtn = document.getElementById('drawer-open');

  if (drawer && openBtn) {
    const scroller = drawer.querySelector('.Drawer-scroller');
    const sheet = drawer.querySelector('.Drawer-sheet');
    const closeBtn = document.getElementById('drawer-close');
    const hasScrollTimeline = CSS.supports('animation-timeline: scroll()');
    let drawerState = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'
    let closeSafetyTimer = null;

    async function openDrawer() {
      if (drawer.open) return;
      clearTimeout(closeSafetyTimer);
      drawerState = 'opening';
      drawer.showModal();

      if (!CSS.supports('scroll-initial-target', 'nearest')) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        );
      }

      if (!hasScrollTimeline) {
        drawer.style.setProperty('--drawer-backdrop', '1');
      }
      scroller.scrollTo({ left: 0, behavior: 'auto' });

      // Ensure state transitions to open even under reduced motion or subpixel DPR
      setTimeout(() => {
        if (drawerState === 'opening' && drawer.open) {
          onDrawerOpened();
        }
      }, 320);
    }

    function closeDrawer() {
      if (!drawer.open) return;
      drawerState = 'closing';
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
      clearTimeout(closeSafetyTimer);
      closeSafetyTimer = setTimeout(() => {
        if (drawerState === 'closing' && drawer.open) {
          onDrawerClosed();
        }
      }, 420);
    }

    function onDrawerOpened() {
      drawerState = 'open';
      openBtn.setAttribute('aria-expanded', 'true');
    }

    function onDrawerClosed() {
      clearTimeout(closeSafetyTimer);
      drawerState = 'closed';
      if (drawer.open) drawer.close();
      if (!hasScrollTimeline) {
        drawer.style.setProperty('--drawer-backdrop', '0');
      }
      openBtn.setAttribute('aria-expanded', 'false');
    }

    const visibleThreshold = 1 / Math.max(window.innerWidth, 320);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !drawer.open) return;
        if (entry.intersectionRatio >= 0.95 && drawerState === 'opening') {
          onDrawerOpened();
        } else if (
          entry.intersectionRatio < visibleThreshold &&
          (drawerState === 'open' || drawerState === 'closing')
        ) {
          onDrawerClosed();
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.95, 1] }
    );
    observer.observe(sheet);

    if (!hasScrollTimeline) {
      scroller.addEventListener(
        'scroll',
        () => {
          const width = sheet.offsetWidth || 1;
          const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
          drawer.style.setProperty('--drawer-backdrop', String(ratio));
        },
        { passive: true }
      );
    }

    openBtn.addEventListener('click', openDrawer);
    closeBtn?.addEventListener('click', closeDrawer);

    drawer.addEventListener('click', (event) => {
      if (!sheet.contains(event.target)) closeDrawer();
    });

    drawer.addEventListener('cancel', (event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      } else {
        onDrawerClosed();
      }
    });

    // Close drawer if user clicks an in-page hash link
    drawer.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', closeDrawer);
    });
  }

  /* ------------------------------------------------------------------------
     2. Gallery Lightbox (<dialog>)
     ------------------------------------------------------------------------ */
  const lightbox = document.getElementById('gallery-lightbox');
  if (lightbox) {
    const lbImg = lightbox.querySelector('#lightbox-img');
    const lbCaption = lightbox.querySelector('#lightbox-caption');
    const lbClose = lightbox.querySelector('#lightbox-close');

    document.querySelectorAll('[data-lightbox-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbImg.src = btn.dataset.lightboxSrc;
        lbImg.alt = btn.dataset.lightboxAlt || '';
        lbCaption.textContent = btn.dataset.lightboxCaption || btn.dataset.lightboxAlt || '';
        lightbox.showModal();
      });
    });

    lbClose?.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) lightbox.close();
    });
  }

  /* ------------------------------------------------------------------------
     3. Accessible Form Validation (:user-invalid + aria-invalid sync + fallback)
     ------------------------------------------------------------------------ */
  const forms = document.querySelectorAll('form[data-inquiry-form], form[data-validate-aria]');
  if (forms.length > 0) {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let announceTimer;
    let announcedField;

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy
        .querySelectorAll('[role="img"][aria-label]')
        .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const error = document.getElementById(el.dataset.error);
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const dirtyState = new WeakMap();
    const flagged = new WeakSet();
    const announced = new WeakSet();

    const syncAria = (el, announce = false) => {
      if (!el.matches?.('input, select, textarea') || el.type === 'radio' || el.type === 'checkbox') {
        return;
      }
      const isInvalid = supportsUserInvalid
        ? el.matches(':user-invalid')
        : el.classList.contains('user-invalid-fallback');

      if (isInvalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    const updateFallback = (el) => {
      if (supportsUserInvalid || !el.checkValidity) return;
      const valid = el.validity.valid;
      el.classList.toggle('user-invalid-fallback', !valid);
      el.classList.toggle('user-valid-fallback', valid);
    };

    forms.forEach((form) => {
      form.querySelectorAll('input, select, textarea').forEach((el) => {
        if (el.type !== 'radio' && el.type !== 'checkbox') {
          el.setAttribute('aria-invalid', 'false');
        }
      });

      form.addEventListener(
        'blur',
        (e) => {
          const el = e.target;
          if (!el.matches?.('input, select, textarea')) return;
          if (!supportsUserInvalid) {
            const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
            state.hasBlurred = true;
            dirtyState.set(el, state);
            if (state.hasInteracted) updateFallback(el);
          }
          syncAria(el, true);
        },
        true
      );

      form.addEventListener('input', (e) => {
        const el = e.target;
        if (!el.matches?.('input, select, textarea')) return;
        if (!supportsUserInvalid) {
          const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
          state.hasInteracted = true;
          dirtyState.set(el, state);
          if (state.hasBlurred) updateFallback(el);
        }
        if (el.hasAttribute('aria-invalid')) syncAria(el);
      });

      form.addEventListener(
        'invalid',
        (e) => {
          const el = e.target;
          if (!supportsUserInvalid) {
            dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
            updateFallback(el);
          }
          announced.add(el);
          syncAria(el);
        },
        true
      );

      form.addEventListener('change', (e) => {
        const el = e.target;
        if (!el.matches?.('input, select, textarea')) return;
        if (!supportsUserInvalid) {
          const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
          state.hasInteracted = true;
          dirtyState.set(el, state);
          if (state.hasBlurred) updateFallback(el);
        }
        syncAria(el, true);
      }, true);

      if (!form.hasAttribute('data-inquiry-form')) return;

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!form.reportValidity()) {
          const firstInvalid = form.querySelector(':invalid');
          firstInvalid?.focus();
          return;
        }
        const statusEl = form.querySelector('[data-form-status]');
        const formData = new FormData(form);
        const topic = formData.get('aihe') || 'yhteydenotto';
        const name = formData.get('nimi') || '';

        if (statusEl) {
          statusEl.hidden = false;
          statusEl.className = 'form-status form-status--success';
          statusEl.textContent =
            `Kiitos, ${name}! Lomake tarkistettiin onnistuneesti (aihe: ${topic}). ` +
            'Tämä on paikallinen esikatseluversio — viestiä ei vielä lähetetä sähköpostiin ennen julkaisua.';
        }
        form.reset();
        setTimeout(() => {
          [...form.elements].forEach((el) => {
            dirtyState.delete(el);
            el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
            syncAria(el);
          });
        });
      });
    });
  }
})();
