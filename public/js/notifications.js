(() => {
  'use strict';

  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

  document.querySelectorAll('[data-notification-id]').forEach((item) => {
    item.addEventListener('click', async () => {
      const id = item.dataset.notificationId;
      const target = item.dataset.linkUrl || '/notifications';

      try {
        const response = await fetch(`/notifications/${id}/read`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-TOKEN': csrfToken
          },
          body: JSON.stringify({})
        });
        if (!response.ok) throw new Error('Gagal menandai notifikasi dibaca.');
      } finally {
        window.location.href = target;
      }
    });
  });

  document.querySelectorAll('[data-notification-read-all]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      try {
        await fetch(form.action, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'X-CSRF-TOKEN': csrfToken
          },
          body: new URLSearchParams(formData)
        });
        window.location.reload();
      } catch {
        form.submit();
      }
    });
  });
})();
