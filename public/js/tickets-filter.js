(() => {
  'use strict';

  const tabs = Array.from(document.querySelectorAll('[data-ticket-tab]'));
  const cards = Array.from(document.querySelectorAll('[data-ticket-card]'));
  const search = document.querySelector('[data-ticket-search]');
  const emptyState = document.querySelector('[data-ticket-empty]');
  let activeStatus = 'all';

  function applyFilters() {
    const query = (search?.value || '').trim().toLowerCase();
    let visibleCount = 0;

    cards.forEach((card) => {
      const statusMatch = activeStatus === 'all' || card.dataset.status === activeStatus;
      const searchMatch = !query || String(card.dataset.search || '').includes(query);
      const visible = statusMatch && searchMatch;
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    });

    if (emptyState) emptyState.hidden = visibleCount !== 0;
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeStatus = tab.dataset.ticketTab || 'all';
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      applyFilters();
    });
  });

  search?.addEventListener('input', applyFilters);

  document.querySelectorAll('[data-download-qr]').forEach((button) => {
    button.addEventListener('click', () => {
      const qr = document.querySelector('[data-ticket-qr]');
      if (!qr || button.disabled) return;
      const link = document.createElement('a');
      link.href = qr.src;
      link.download = 'eventra-ticket-qr.png';
      link.click();
    });
  });

  applyFilters();
})();
