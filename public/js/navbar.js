(function () {
  'use strict';

  const topbar = document.querySelector('[data-topbar]');
  if (!topbar || !topbar.classList.contains('topbar--overlay')) return;

  function updateTopbar() {
    topbar.classList.toggle('is-scrolled', window.scrollY > 40);
  }

  updateTopbar();
  window.addEventListener('scroll', updateTopbar, { passive: true });
})();
