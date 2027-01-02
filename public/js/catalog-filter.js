(function () {
  'use strict';

  const form = document.querySelector('.catalog-filter-form');
  const results = document.querySelector('#catalog-results');
  let abortController;
  let searchTimer;
  let slowTimer;
  let skeletonTimer;
  let lastRequestUrl = null;

  function clearCatalogStateTimers() {
    window.clearTimeout(slowTimer);
    window.clearTimeout(skeletonTimer);
  }

  function removeCatalogLoadingUi() {
    results?.querySelector('[data-catalog-loading-ui]')?.remove();
  }

  function showCatalogLoadingUi() {
    if (!results) return;
    const loadingUi = document.createElement('div');
    loadingUi.className = 'catalog-loading-ui';
    loadingUi.dataset.catalogLoadingUi = '';

    const slowText = document.createElement('p');
    slowText.className = 'catalog-loading-slow';
    slowText.dataset.catalogSlowText = '';
    slowText.textContent = 'Masih memuat data…';
    slowText.hidden = true;

    const skeleton = document.createElement('div');
    skeleton.className = 'catalog-skeleton-grid';
    skeleton.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 6; index += 1) {
      const card = document.createElement('div');
      card.className = 'catalog-skeleton-card';
      card.appendChild(Object.assign(document.createElement('div'), { className: 'catalog-skeleton-media' }));
      card.appendChild(Object.assign(document.createElement('div'), { className: 'catalog-skeleton-line' }));
      card.appendChild(Object.assign(document.createElement('div'), { className: 'catalog-skeleton-line catalog-skeleton-line--short' }));
      skeleton.appendChild(card);
    }

    loadingUi.append(slowText, skeleton);
    results.appendChild(loadingUi);
  }

  function showCatalogError(url) {
    if (!results) return;
    const errorBox = document.createElement('div');
    errorBox.className = 'catalog-load-error';
    errorBox.dataset.catalogErrorUi = '';
    const message = document.createElement('p');
    message.textContent = 'Koneksi lambat atau gagal memuat data.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-dark';
    retry.textContent = 'Coba Lagi';
    retry.addEventListener('click', () => updateCatalog(url));
    errorBox.append(message, retry);
    results.appendChild(errorBox);
  }

  function syncFormFieldsFromUrl(url) {
    if (!form) return;

    const params = new URL(url, window.location.origin).searchParams;
    const searchInput = form.querySelector('input[name="search"]');
    const categorySelect = form.querySelector('select[name="category"]');
    const statusSelect = form.querySelector('select[name="status"]');

    if (searchInput) searchInput.value = params.get('search') || '';
    if (categorySelect) categorySelect.value = params.get('category') || '';
    if (statusSelect) statusSelect.value = params.get('status') || 'all';
  }

  function buildUrl(resetPage = true) {
    if (!form) return window.location.href;

    const params = new FormData(form);
    const url = new URL(form.action);
    url.search = '';

    params.forEach((value, key) => {
      if (String(value).trim()) url.searchParams.append(key, String(value).trim());
    });

    if (resetPage) url.searchParams.delete('page');
    return url.toString();
  }

  function replaceCatalogElement(source, selector) {
    const target = document.querySelector(selector);
    const replacement = source.querySelector(selector);
    if (target && replacement) target.outerHTML = replacement.outerHTML;
    if (!target && replacement) {
      const container = document.querySelector('.catalog-toolbar-row');
      if (container) container.insertAdjacentHTML('beforeend', replacement.outerHTML);
    }
    if (target && !replacement) target.remove();
  }

  async function updateCatalog(url, options = {}) {
    const { pushHistory = true, scrollToCatalog = false } = options;
    if (!results) return;
    lastRequestUrl = url;

    if (abortController) abortController.abort();
    abortController = new AbortController();
    results.classList.add('is-loading');
    removeCatalogLoadingUi();
    results.querySelector('[data-catalog-error-ui]')?.remove();
    clearCatalogStateTimers();

    skeletonTimer = window.setTimeout(showCatalogLoadingUi, 180);
    slowTimer = window.setTimeout(() => {
      const slowText = results.querySelector('[data-catalog-slow-text]');
      if (slowText) slowText.hidden = false;
    }, 2500);

    const timeoutId = window.setTimeout(() => abortController.abort(), 8000);

    try {
      const response = await fetch(url, {
        headers: { 'X-Requested-With': 'fetch' },
        signal: abortController.signal
      });
      if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);

      const html = await response.text();
      const source = new DOMParser().parseFromString(html, 'text/html');
      const sourceResults = source.querySelector('#catalog-results');
      const sourceCount = source.querySelector('#catalog-count');
      const targetCount = document.querySelector('#catalog-count');

      if (!sourceResults || !sourceCount) throw new Error('Catalog response is incomplete');

      results.innerHTML = sourceResults.innerHTML;
      if (targetCount) targetCount.textContent = sourceCount.textContent;

      replaceCatalogElement(source, '[data-filter-toggle]');
      replaceCatalogElement(source, '.filter-reset-link');
      syncFormFieldsFromUrl(url);

      if (pushHistory) window.history.pushState({}, '', url);
      if (scrollToCatalog) {
        document.querySelector('#katalog-event')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        removeCatalogLoadingUi();
        showCatalogError(url);
      } else {
        removeCatalogLoadingUi();
        showCatalogError(url);
      }
    } finally {
      window.clearTimeout(timeoutId);
      clearCatalogStateTimers();
      results.classList.remove('is-loading');
      results.querySelector('[data-catalog-loading-ui]')?.remove();
    }
  }

  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-filter-toggle]');
    if (!toggle) return;

    const drawer = document.querySelector('[data-filter-drawer]');
    if (!drawer) return;

    const isOpen = drawer.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    updateCatalog(buildUrl());
  });

  form?.querySelector('input[name="search"]')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => updateCatalog(buildUrl()), 350);
  });

  form?.querySelectorAll('select[name="category"], select[name="status"]').forEach((select) => {
    select.addEventListener('change', () => updateCatalog(buildUrl()));
  });

  document.addEventListener('click', (event) => {
    const reset = event.target.closest('.filter-reset-link');
    if (reset) {
      event.preventDefault();
      clearTimeout(searchTimer);
      syncFormFieldsFromUrl(reset.href);
      updateCatalog(reset.href);
      return;
    }

    const pageLink = event.target.closest('.pagination a');
    if (pageLink) {
      event.preventDefault();
      updateCatalog(pageLink.href, { scrollToCatalog: true });
    }
  });

  window.addEventListener('popstate', () => {
    syncFormFieldsFromUrl(window.location.href);
    updateCatalog(window.location.href, { pushHistory: false });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;

    const drawer = document.querySelector('[data-filter-drawer]');
    const toggle = document.querySelector('[data-filter-toggle]');
    if (!drawer) return;

    drawer.classList.remove('is-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  });
})();
