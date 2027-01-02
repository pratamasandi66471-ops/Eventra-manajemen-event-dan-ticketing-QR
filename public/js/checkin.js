(() => {
  'use strict';

  const form = document.getElementById('manual-form');
  if (!form) return;

  const input = document.getElementById('ticket-code');
  const cameraToggle = document.getElementById('camera-toggle');
  const cameraToggleText = document.querySelector('[data-camera-toggle-text]');
  const cameraStatus = document.getElementById('camera-status');
  const cameraError = document.getElementById('camera-error');
  const recentLogsBody = document.getElementById('recent-logs-body');
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const toast = document.querySelector('[data-checkin-toast]');
  const toastIcon = document.querySelector('[data-checkin-toast-icon]');
  const toastTitle = document.querySelector('[data-checkin-toast-title]');
  const toastPerson = document.querySelector('[data-checkin-toast-person]');
  const toastMessage = document.querySelector('[data-checkin-toast-message]');
  const toastClose = document.querySelector('[data-checkin-toast-close]');
  const soundToggle = document.querySelector('[data-sound-toggle]');
  const soundToggleText = document.querySelector('[data-sound-toggle-text]');
  const pagination = document.querySelector('[data-checkin-pagination]');
  const prevPageButton = document.querySelector('[data-checkin-prev]');
  const nextPageButton = document.querySelector('[data-checkin-next]');
  const pageLabel = document.querySelector('[data-checkin-page-label]');

  let scanner = null;
  let busy = false;
  let isScanning = false;
  let soundEnabled = true;
  let audioContext = null;
  let toastTimer = null;
  let checkinPage = 1;
  const PAGE_SIZE = 6;

  const COOLDOWN_MS = 2500;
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

  function getAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioContext) audioContext = new AudioContextClass();
    return audioContext;
  }

  async function playTone(frequency, durationMs) {
    const context = getAudioContext();
    if (!context) return;
    if (context.state === 'suspended') await context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + durationMs / 1000);
  }

  async function playFeedback(kind) {
    if (!soundEnabled) return;
    try {
      if (kind === 'success') {
        await playTone(880, 120);
        navigator.vibrate?.(80);
      } else {
        await playTone(280, 110);
        window.setTimeout(() => playTone(280, 110), 70);
        navigator.vibrate?.([100, 60, 100]);
      }
    } catch (error) {
      console.warn('[checkin] Feedback audio tidak tersedia:', error.message);
    }
  }

  function hideCheckinToast() {
    if (!toast) return;
    toast.classList.remove('is-visible');
    window.setTimeout(() => {
      if (!toast.classList.contains('is-visible')) toast.hidden = true;
    }, 220);
  }

  function showCheckinToast(data) {
    if (!toast) return;
    const kind = data.result === 'success' ? 'success' : data.result === 'duplicate' ? 'warning' : 'error';
    const title =
      data.result === 'success'
        ? 'Check-in Berhasil'
        : data.result === 'duplicate'
          ? 'Sudah Digunakan'
          : 'Tiket Ditolak';
    toast.className = `checkin-toast is-visible checkin-toast--${kind}`;
    toast.hidden = false;
    toastTitle.textContent = title;
    toastPerson.textContent = data.ticket?.attendee || 'Peserta tidak dikenal';
    const eventName = data.ticket?.event ? ` · ${data.ticket.event}` : '';
    const ticketCode = data.ticket?.code ? ` · ${data.ticket.code}` : '';
    toastMessage.textContent = `${data.note || ''}${eventName}${ticketCode}`.trim();
    toastIcon.textContent = kind === 'success' ? '✓' : kind === 'warning' ? '!' : '×';

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideCheckinToast, 2800);
    playFeedback(kind);
  }

  function showCameraError(message) {
    if (cameraError) {
      cameraError.textContent = message;
      cameraError.hidden = false;
    }
  }

  function clearCameraError() {
    if (cameraError) {
      cameraError.textContent = '';
      cameraError.hidden = true;
    }
  }

  function describeCameraError(error) {
    const name = error?.name || '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Izin kamera ditolak. Aktifkan izin kamera pada pengaturan browser lalu coba lagi.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'Kamera tidak ditemukan pada perangkat ini. Sambungkan kamera atau gunakan input kode manual.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Kamera sedang digunakan aplikasi lain atau tidak dapat diaktifkan. Tutup aplikasi lain lalu coba lagi.';
    }
    if (name === 'OverconstrainedError') {
      return 'Kamera tidak mendukung pengaturan yang diminta. Mencoba kamera yang tersedia.';
    }
    return error?.message || 'Tidak dapat mengaktifkan kamera. Pastikan izin kamera diberikan dan coba lagi.';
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

    checkinPage = 1;
    renderCheckinPagination();
  }

  function getCheckinRows() {
    return Array.from(recentLogsBody?.querySelectorAll('tr') || []).filter((row) => !row.querySelector('.empty-cell'));
  }

  function renderCheckinPagination() {
    const rows = getCheckinRows();
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    checkinPage = Math.min(checkinPage, totalPages);

    rows.forEach((row, index) => {
      row.hidden = index < (checkinPage - 1) * PAGE_SIZE || index >= checkinPage * PAGE_SIZE;
    });

    if (pagination) pagination.hidden = rows.length <= PAGE_SIZE;
    if (pageLabel) pageLabel.textContent = `${checkinPage} / ${totalPages}`;
    if (prevPageButton) prevPageButton.disabled = checkinPage <= 1;
    if (nextPageButton) nextPageButton.disabled = checkinPage >= totalPages;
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

      showCheckinToast(data);
      if (data.recentLogs) {
        renderRecentLogs(data.recentLogs);
      }
      if (!fromCamera) {
        input.value = '';
        input.focus();
      }
    } catch (error) {
      const errorData = {
        result: 'invalid',
        note: error.message || 'Terjadi gangguan jaringan saat validasi.'
      };
      showCheckinToast(errorData);
    } finally {
      busy = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    validateCode(input.value, false);
  });

  toastClose?.addEventListener('click', hideCheckinToast);
  soundToggle?.addEventListener('click', async () => {
    soundEnabled = !soundEnabled;
    soundToggle.setAttribute('aria-pressed', String(soundEnabled));
    if (soundToggleText) soundToggleText.textContent = soundEnabled ? 'Suara Aktif' : 'Suara Senyap';
    if (soundEnabled) {
      const context = getAudioContext();
      if (context?.state === 'suspended') await context.resume();
    }
  });

  if (cameraToggle) {
    cameraToggle.addEventListener('click', async () => {
      if (isScanning) {
        try {
          await scanner.stop();
          isScanning = false;
          setCameraStatus(false, 'Kamera Nonaktif');
          cameraToggle.classList.remove('is-stopping');
          cameraToggle.setAttribute('aria-pressed', 'false');
          if (cameraToggleText) cameraToggleText.textContent = 'Aktifkan Kamera';
        } catch (error) {
          console.error('[checkin] Gagal menghentikan kamera:', error);
        }
        return;
      }

      const context = getAudioContext();
      if (context?.state === 'suspended') await context.resume();
      clearCameraError();
      if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
        showCameraError('Kamera membutuhkan koneksi HTTPS (mis. ngrok) atau localhost.');
        setCameraStatus(false, 'Kamera Nonaktif');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        showCameraError('Kamera membutuhkan koneksi HTTPS (mis. ngrok) atau localhost.');
        setCameraStatus(false, 'Kamera Nonaktif');
        return;
      }
      if (!window.Html5Qrcode) {
        showCheckinToast({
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
        let cameras = [];
        try {
          cameras = await window.Html5Qrcode.getCameras();
        } catch (error) {
          throw error;
        }
        if (!cameras.length) {
          const error = new Error('Perangkat kamera tidak ditemukan.');
          error.name = 'NotFoundError';
          throw error;
        }

        const preferredCamera =
          cameras.find((camera) => /back|rear|environment/i.test(camera.label)) || cameras[0];
        try {
          await scanner.start(
            preferredCamera.id,
            { fps: 10, qrbox: { width: 220, height: 220 }, videoConstraints: { facingMode: 'environment' } },
            (decodedText) => validateCode(decodedText, true),
            () => {}
          );
        } catch (error) {
          await scanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            (decodedText) => validateCode(decodedText, true),
            () => {}
          );
        }
        isScanning = true;
        setCameraStatus(true, 'Kamera Aktif');
        clearCameraError();
        cameraToggle.classList.add('is-stopping');
        cameraToggle.setAttribute('aria-pressed', 'true');
        if (cameraToggleText) cameraToggleText.textContent = 'Hentikan Kamera';
      } catch (error) {
        isScanning = false;
        setCameraStatus(false, 'Kamera Nonaktif');
        showCameraError(describeCameraError(error));
        showCheckinToast({
          result: 'invalid',
          note: describeCameraError(error)
        });
      }
    });
  }

  prevPageButton?.addEventListener('click', () => {
    checkinPage = Math.max(1, checkinPage - 1);
    renderCheckinPagination();
  });

  nextPageButton?.addEventListener('click', () => {
    checkinPage += 1;
    renderCheckinPagination();
  });

  renderCheckinPagination();
})();
