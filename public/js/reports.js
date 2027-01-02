(() => {
  'use strict';

  const tableBody = document.querySelector('[data-report-table-body]');
  const pagination = document.querySelector('[data-report-pagination]');
  const prevButton = document.querySelector('[data-report-prev]');
  const nextButton = document.querySelector('[data-report-next]');
  const pageLabel = document.querySelector('[data-report-page-label]');
  const PAGE_SIZE = 6;
  let currentPage = 1;

  function renderReportPagination() {
    if (!tableBody) return;
    const rows = Array.from(tableBody.querySelectorAll('tr')).filter((row) => !row.querySelector('.empty-cell'));
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    rows.forEach((row, index) => {
      row.hidden = index < (currentPage - 1) * PAGE_SIZE || index >= currentPage * PAGE_SIZE;
    });
    if (pagination) pagination.hidden = rows.length <= PAGE_SIZE;
    if (pageLabel) pageLabel.textContent = `${currentPage} / ${totalPages}`;
    if (prevButton) prevButton.disabled = currentPage <= 1;
    if (nextButton) nextButton.disabled = currentPage >= totalPages;
  }

  prevButton?.addEventListener('click', () => {
    currentPage = Math.max(1, currentPage - 1);
    renderReportPagination();
  });
  nextButton?.addEventListener('click', () => {
    currentPage += 1;
    renderReportPagination();
  });
  renderReportPagination();

  const dataNode = document.getElementById('report-chart-data');
  if (!dataNode || typeof window.Chart === 'undefined') return;

  let payload;
  try {
    payload = JSON.parse(dataNode.textContent || '{}');
  } catch (error) {
    console.error('[reports] Gagal membaca data grafik:', error);
    return;
  }

  const revenueCanvas = document.getElementById('revenueChart');
  if (revenueCanvas && Array.isArray(payload.revenueLabels)) {
    const ctx = revenueCanvas.getContext('2d');
    const barGradient = ctx.createLinearGradient(0, 0, 0, 260);
    barGradient.addColorStop(0, '#10B981');
    barGradient.addColorStop(1, '#047857');

    const compactIdr = (value) =>
      new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

    const fullIdr = (value) =>
      new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

    new window.Chart(revenueCanvas, {
      type: 'bar',
      data: {
        labels: payload.revenueLabels,
        datasets: [
          {
            label: 'Pendapatan',
            data: payload.revenueValues || [],
            backgroundColor: barGradient,
            borderRadius: 6,
            maxBarThickness: 48
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => ` ${fullIdr(context.raw)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#6B7280', maxRotation: 25, minRotation: 0 }
          },
          y: {
            beginAtZero: true,
            grid: { color: '#E5E7EB' },
            ticks: { color: '#6B7280', callback: compactIdr }
          }
        }
      }
    });
  }

  const attendanceCanvas = document.getElementById('attendanceChart');
  if (attendanceCanvas && Array.isArray(payload.attendanceValues)) {
    new window.Chart(attendanceCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Sudah Check-in', 'Belum Hadir'],
        datasets: [
          {
            data: payload.attendanceValues,
            backgroundColor: ['#10B981', '#E5E7EB'],
            borderColor: '#FFFFFF',
            borderWidth: 4,
            hoverOffset: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => ` ${context.label}: ${context.raw} tiket`
            }
          }
        }
      }
    });
  }
})();
