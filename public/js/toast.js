(() => {
  'use strict';

  const exitDuration = 220;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('[data-toast]').forEach((toast) => {
    const closeButton = toast.querySelector('[data-toast-close]');
    const duration = toast.classList.contains('flash-island--error') ? 5000 : 3800;
    let remaining = duration;
    let startedAt = Date.now();
    let timer = null;

    const removeToast = () => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), reducedMotion ? 0 : exitDuration);
    };

    const stopTimer = () => {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    };

    const startTimer = () => {
      if (timer || toast.classList.contains('is-leaving') || remaining <= 0) return;
      startedAt = Date.now();
      timer = window.setTimeout(removeToast, remaining);
    };

    if (closeButton) {
      closeButton.addEventListener('click', () => {
        stopTimer();
        removeToast();
      });
    }

    toast.addEventListener('mouseenter', stopTimer);
    toast.addEventListener('mouseleave', startTimer);
    toast.addEventListener('focusin', stopTimer);
    toast.addEventListener('focusout', (event) => {
      if (!toast.contains(event.relatedTarget)) startTimer();
    });

    startTimer();
  });
})();
