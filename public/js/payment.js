(() => {
  'use strict';

  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

  async function createOrResumePayment(button) {
    const ticketId = button.dataset.payTicket;
    let snapToken = button.dataset.snapToken;

    button.disabled = true;
    const message = document.querySelector('[data-payment-message]');

    try {
      if (!snapToken) {
        const response = await fetch(`/api/payments/midtrans/tickets/${ticketId}`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-TOKEN': csrfToken
          },
          body: JSON.stringify({})
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.note || 'Pembayaran belum dapat dibuat.');
        }
        snapToken = result.snap_token;
        button.dataset.snapToken = snapToken;
      }

      if (!window.snap || !snapToken) {
        throw new Error('Snap belum siap. Muat ulang halaman lalu coba lagi.');
      }

      window.snap.pay(snapToken, {
        onSuccess: () => window.location.reload(),
        onPending: () => window.setTimeout(() => window.location.reload(), 1200),
        onError: () => {
          if (message) message.textContent = 'Pembayaran gagal. Tiket tetap tersimpan dan dapat dicoba lagi.';
        },
        onClose: () => {
          if (message) message.textContent = 'Pembayaran ditutup sebelum selesai. Tiket tetap tersimpan.';
        }
      });
    } catch (error) {
      if (message) message.textContent = error.message || 'Pembayaran belum dapat diproses.';
    } finally {
      button.disabled = false;
    }
  }

  document.querySelectorAll('[data-pay-ticket]').forEach((button) => {
    button.addEventListener('click', () => createOrResumePayment(button));
  });
})();
