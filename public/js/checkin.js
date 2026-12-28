(() => {
  'use strict';

  const form = document.getElementById('manual-form');
  if (!form) return;

  const resultBox = document.getElementById('scan-result');
  const input = document.getElementById('ticket-code');
  const startBtn = document.getElementById('start-scan');
  const stopBtn = document.getElementById('stop-scan');
  const cameraStatus = document.getElementById('camera-status');
  const recentLogsBody = document.getElementById('recent-logs-body');
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');

  let scanner = null;
  let busy = false;
  let isScanning = false;

  // Cooldown 3.5 detik per kode tiket di frontend untuk mencegah duplikat palsu saat QR masih di depan kamera
  const COOLDOWN_MS = 3500;
  let lastCode = '';
  let lastScanAt = 0;

  const STATUS_META = {
    success: { title: 'Check-in Berhasil', className: 'is-success', badge: 'Berhasil', badgeClass: 'status-success' },
    duplicate: { title: 'Tiket Sudah Digunakan', className: 'is-duplicate', badge: 'Duplikat', badgeClass: 'status-warning' },
    invalid: { title: 'Tiket Tidak Valid', className: 'is-invalid', badge: 'Tidak Valid', badgeClass: 'status-danger' }
  };

  function setCameraStatus(active, label) {
    if (!cameraStatus) return;
    cameraStatus.classList.toggle('is-active', active);
    const textEl = cameraStatus.querySelector('[data-camera-status-text]');
    if (textEl) textEl.textContent = label;
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /**
   * Menampilkan hasil validasi dengan DOM API (tanpa innerHTML) agar aman dari XSS.
   */
  function showResult(data) {
    const meta = STATUS_META[data.result] || STATUS_META.invalid;
    resultBox.className = `scan-result ${meta.className}`;
    clearChildren(resultBox);

    resultBox.appendChild(createEl('strong', '', meta.title));
    resultBox.appendChild(createEl('p', '', data.note || ''));

    if (data.ticket) {
      const details = createEl('div', 'result-ticket-meta');
      details.appendChild(createEl('b', '', data.ticket.attendee));
      details.appendChild(createEl('span', '', data.ticket.event));
      details.appendChild(
        createEl('span', 'mono', `${data.ticket.code} · ${data.ticket.quantity} tiket · ${data.ticket.statusLabel || ''}`)
      );
      resultBox.appendChild(details);
    }
  }

  function renderRecentLogs(logs) {
    if (!recentLogsBody || !Array.isArray(logs)) return;
    clearChildren(recentLogsBody);

    if (!logs.length) {
      const tr = createEl('tr');
      const td = createEl('td', 'empty-cell', 'Belum ada aktivitas check-in.');
      td.colSpan = 5;
      tr.appendChild(td);
      recentLogsBody.appendChild(tr);
      return;
    }

    logs.forEach((log) => {
      const meta = STATUS_META[log.result] || STATUS_META.invalid;
      const tr = createEl('tr');

      tr.appendChild(createEl('td', 'mono', log.ticket_code || log.attempted_code || '-'));
      tr.appendChild(createEl('td', '', log.attendee_name || 'Tidak dikenal'));
      tr.appendChild(createEl('td', '', log.event_title || '-'));

      const statusTd = createEl('td');
      statusTd.appendChild(createEl('span', `status-badge ${meta.badgeClass}`, meta.badge));
      tr.appendChild(statusTd);

      tr.appendChild(createEl('td', '', log.scan_time || '-'));
      recentLogsBody.appendChild(tr);
    });
  }

  async function validateCode(rawCode, fromCamera = false) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || busy) return;

    const now = Date.now();
    if (fromCamera && code === lastCode && now - lastScanAt < COOLDOWN_MS) {
      return;
    }

    busy = true;
    lastCode = code;
    lastScanAt = now;

    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (csrfMeta?.content) {
        headers['X-CSRF-Token'] = csrfMeta.content;
      }

      const response = await fetch('/checkin/scan', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ticket_code: code })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.note || 'Validasi tiket gagal.');
      }

      showResult(data);
      if (data.recentLogs) {
        renderRecentLogs(data.recentLogs);
      }
      if (!fromCamera) {
        input.value = '';
        input.focus();
      }
    } catch (error) {
      showResult({
        result: 'invalid',
        note: error.message || 'Terjadi gangguan jaringan saat validasi.'
      });
    } finally {
      busy = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    validateCode(input.value, false);
  });

  if (startBtn) {
    startBtn.addEventListener('click', async () => {
      if (isScanning) return;
      if (!window.Html5Qrcode) {
        showResult({
          result: 'invalid',
          note: 'Library pemindai kamera gagal dimuat. Gunakan input kode manual atau periksa koneksi internet.'
        });
        return;
      }
      setCameraStatus(false, 'Meminta izin...');
      try {
        if (!scanner) {
          scanner = new window.Html5Qrcode('reader');
        }
        const cameras = await window.Html5Qrcode.getCameras();
        if (!cameras.length) {
          throw new Error('Perangkat kamera tidak ditemukan.');
        }
        await scanner.start(
          cameras[0].id,
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => validateCode(decodedText, true),
          () => {}
        );
        isScanning = true;
        setCameraStatus(true, 'Kamera Aktif');
      } catch (error) {
        isScanning = false;
        setCameraStatus(false, 'Kamera Nonaktif');
        showResult({
          result: 'invalid',
          note: error.message || 'Tidak dapat mengaktifkan kamera. Pastikan izin kamera diberikan.'
        });
      }
    });
  }

  if (stopBtn) {
    stopBtn.addEventListener('click', async () => {
      if (!scanner || !isScanning) return;
      try {
        await scanner.stop();
        isScanning = false;
        setCameraStatus(false, 'Kamera Nonaktif');
      } catch (error) {
        console.error('[checkin] Gagal menghentikan kamera:', error);
      }
    });
  }
})();
