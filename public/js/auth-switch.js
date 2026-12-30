(function () {
  'use strict';

  const card = document.querySelector('[data-auth-card]');
  if (!card) return;

  const tabs = Array.from(document.querySelectorAll('[data-auth-switch]'));

  function setMode(mode) {
    const isRegister = mode === 'register';
    card.classList.toggle('is-signup', isRegister);

    const title = document.querySelector('[data-auth-mobile-title]');
    const description = document.querySelector('[data-auth-mobile-desc]');
    if (title) title.textContent = isRegister ? 'Buat Akun' : 'Selamat Datang';
    if (description) description.textContent = isRegister
      ? 'Mulai pesan tiket event favorit Anda.'
      : 'Masuk untuk mengelola tiket dan jadwal event.';

    window.history.replaceState({}, '', isRegister ? '/auth/register' : '/auth/login');

    document.querySelectorAll('.bottom-nav-item').forEach((item) => {
      item.classList.toggle('is-active', item.getAttribute('href') === (isRegister ? '/auth/register' : '/auth/login'));
    });

    if (window.innerWidth <= 768) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.authSwitch));
  });

  document.querySelectorAll('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = button.closest('.auth-input-wrap')?.querySelector('[data-password-input]');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
      button.setAttribute('aria-pressed', String(show));
    });
  });
})();
