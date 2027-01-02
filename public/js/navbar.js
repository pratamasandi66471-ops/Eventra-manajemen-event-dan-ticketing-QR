(function () {
  'use strict';

  const topbar = document.querySelector('[data-topbar]');
  if (topbar && topbar.classList.contains('topbar--overlay')) {
    function updateTopbar() {
      topbar.classList.toggle('is-scrolled', window.scrollY > 40);
    }

    updateTopbar();
    window.addEventListener('scroll', updateTopbar, { passive: true });
  }

  const trigger = document.querySelector('[data-notification-trigger]');
  const popover = document.querySelector('[data-notification-popover]');
  if (!trigger || !popover) return;

  const close = () => {
    popover.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.classList.remove('is-open');
  };

  trigger.addEventListener('click', () => {
    const opening = popover.hidden;
    popover.hidden = !opening;
    trigger.setAttribute('aria-expanded', String(opening));
    trigger.classList.toggle('is-open', opening);
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-notification-menu]')) close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
})();
