(() => {
  'use strict';

  const tabs = Array.from(document.querySelectorAll('[data-ticket-tab]'));
  const cards = Array.from(document.querySelectorAll('[data-ticket-card]'));
  const search = document.querySelector('[data-ticket-search]');
  const emptyState = document.querySelector('[data-ticket-empty]');
  const pagination = document.querySelector('[data-ticket-pagination]');
  const prevButton = document.querySelector('[data-ticket-prev]');
  const nextButton = document.querySelector('[data-ticket-next]');
  const pageLabel = document.querySelector('[data-ticket-page-label]');
  let activeStatus = 'all';
  let currentPage = 1;
  const PAGE_SIZE = 6;

  function applyFilters() {
    const query = (search?.value || '').trim().toLowerCase();
    let visibleCount = 0;

    const visibleCards = [];
    cards.forEach((card) => {
      const statusMatch = activeStatus === 'all' || card.dataset.status === activeStatus;
      const searchMatch = !query || String(card.dataset.search || '').includes(query);
      const visible = statusMatch && searchMatch;
      card.hidden = true;
      if (visible) visibleCards.push(card);
    });

    const totalPages = Math.max(1, Math.ceil(visibleCards.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    visibleCards.forEach((card, index) => {
      card.hidden =
        index < (currentPage - 1) * PAGE_SIZE ||
        index >= currentPage * PAGE_SIZE;
    });
    visibleCount = visibleCards.length;

    if (emptyState) emptyState.hidden = visibleCount !== 0;
    if (pagination) pagination.hidden = visibleCount <= PAGE_SIZE;
    if (pageLabel) pageLabel.textContent = `${currentPage} / ${totalPages}`;
    if (prevButton) prevButton.disabled = currentPage <= 1;
    if (nextButton) nextButton.disabled = currentPage >= totalPages;
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeStatus = tab.dataset.ticketTab || 'all';
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      currentPage = 1;
      applyFilters();
    });
  });

  search?.addEventListener('input', () => {
    currentPage = 1;
    applyFilters();
  });

  prevButton?.addEventListener('click', () => {
    currentPage = Math.max(1, currentPage - 1);
    applyFilters();
  });

  nextButton?.addEventListener('click', () => {
    currentPage += 1;
    applyFilters();
  });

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
