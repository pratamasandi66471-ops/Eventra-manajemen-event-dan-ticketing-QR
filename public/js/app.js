(() => {
  'use strict';

  // 0. Collapsible Event Filters
  document.querySelectorAll('[data-filter-toggle]').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const options = document.getElementById(toggle.getAttribute('aria-controls'));
      if (!options) return;
      const isOpen = options.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  });

  // 0. Banner Upload Preview
  const bannerInput = document.getElementById('event-banner');
  const bannerPreview = document.getElementById('banner-preview');
  let bannerPreviewUrl = null;
  if (bannerInput && bannerPreview) {
    bannerInput.addEventListener('change', () => {
      const file = bannerInput.files && bannerInput.files[0];
      if (!file) return;
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
      bannerPreviewUrl = URL.createObjectURL(file);
      bannerPreview.src = bannerPreviewUrl;
    });
  }

  // 0. One-time Splash Screen (per tab session)
  const splashScreen = document.getElementById('splash-screen');
  if (splashScreen) {
    if (sessionStorage.getItem('eventra_splash_shown')) {
      splashScreen.classList.add('is-hidden');
      splashScreen.remove();
    } else {
      sessionStorage.setItem('eventra_splash_shown', '1');
      window.setTimeout(() => {
        splashScreen.classList.add('is-hidden');
        window.setTimeout(() => splashScreen.remove(), 450);
      }, 1200);
    }
  }

  // 1. Mobile Navigation Toggle
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const nav = document.querySelector('[data-nav]');
  if (menuToggle && nav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  // 2. Flash Alerts Auto-Dismiss & Manual Close
  document.querySelectorAll('.alert').forEach((alertEl) => {
    const closeBtn = alertEl.querySelector('[data-alert-close]');
    const dismiss = () => {
      alertEl.classList.add('is-fading');
      window.setTimeout(() => alertEl.remove(), 260);
    };
    if (closeBtn) closeBtn.addEventListener('click', dismiss);
    window.setTimeout(dismiss, 5500);
  });

  // 3. Hydrate Quota Progress Bars (CSP-safe, tanpa inline style="")
  document.querySelectorAll('[data-progress-width]').forEach((bar) => {
    const width = Math.max(0, Math.min(100, Number(bar.getAttribute('data-progress-width')) || 0));
    bar.style.width = `${width}%`;
  });

  // 4. Fallback Image Handler (CSP-safe, tanpa inline onerror="")
  document.querySelectorAll('img[data-fallback-src]').forEach((img) => {
    img.addEventListener('error', () => {
      const fallback = img.getAttribute('data-fallback-src');
      if (fallback && img.getAttribute('src') !== fallback) {
        img.setAttribute('src', fallback);
      }
    }, { once: true });
  });

  // 5. Show / Hide Password Toggle
  document.querySelectorAll('[data-password-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-password-toggle');
      const input = document.getElementById(targetId);
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.setAttribute('aria-label', isHidden ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
      btn.setAttribute('aria-pressed', String(isHidden));
    });
  });

  // 6. Live Subtotal Calculation on Event Detail Booking Form
  const qtyInput = document.querySelector('[data-booking-qty]');
  const subtotalEl = document.querySelector('[data-booking-subtotal]');
  if (qtyInput && subtotalEl) {
    const unitPrice = Number(qtyInput.getAttribute('data-unit-price')) || 0;
    const maxQty = Number(qtyInput.getAttribute('max')) || 10;
    const formatter = new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    });
    const updateSubtotal = () => {
      const raw = Number.parseInt(qtyInput.value, 10);
      const qty = Number.isFinite(raw) ? Math.max(1, Math.min(maxQty, raw)) : 1;
      subtotalEl.textContent = formatter.format(unitPrice * qty);
    };
    qtyInput.addEventListener('input', updateSubtotal);
    updateSubtotal();
  }

  // 7. Print Trigger Buttons (CSP-safe, tanpa inline onclick="")
  document.querySelectorAll('[data-print]').forEach((btn) => {
    btn.addEventListener('click', () => window.print());
  });

  // 8. Loading State on Form Submit (mencegah double submit)
  document.querySelectorAll('form[data-loading-form]').forEach((form) => {
    form.addEventListener('submit', () => {
      const submitBtn = form.querySelector('button[type="submit"]');
      if (!submitBtn) return;
      submitBtn.disabled = true;
      const loadingLabel = submitBtn.getAttribute('data-loading-text');
      if (loadingLabel) submitBtn.textContent = loadingLabel;
    });
  });

  // 9. Accessible Delete Confirmation Modal
  const modal = document.getElementById('confirm-modal');
  const modalTitle = document.getElementById('confirm-modal-title');
  const modalMessage = document.getElementById('confirm-modal-message');
  const modalCancel = document.getElementById('confirm-modal-cancel');
  const modalConfirm = document.getElementById('confirm-modal-confirm');
  let pendingForm = null;

  const closeModal = () => {
    if (!modal) return;
    modal.hidden = true;
    pendingForm = null;
  };

  if (modal && modalCancel && modalConfirm) {
    document.querySelectorAll('[data-confirm-trigger]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        const form = btn.closest('form');
        if (!form) return;
        event.preventDefault();
        pendingForm = form;
        if (modalTitle) {
          modalTitle.textContent = btn.getAttribute('data-confirm-title') || 'Konfirmasi Tindakan';
        }
        if (modalMessage) {
          modalMessage.textContent = btn.getAttribute('data-confirm-message') || 'Apakah Anda yakin ingin melanjutkan tindakan ini?';
        }
        modal.hidden = false;
        modalCancel.focus();
      });
    });

    modalCancel.addEventListener('click', closeModal);
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.hidden) closeModal();
    });
    modalConfirm.addEventListener('click', () => {
      if (pendingForm) {
        const formToSubmit = pendingForm;
        closeModal();
        formToSubmit.submit();
      }
    });
  }
})();
