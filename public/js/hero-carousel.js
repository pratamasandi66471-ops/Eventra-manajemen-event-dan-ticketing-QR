(function () {
  'use strict';

  const viewport = document.querySelector('.hero-marquee');
  const track = document.querySelector('.marquee-track');

  if (!viewport || !track) return;

  const cards = Array.from(track.querySelectorAll('.showcase-card'));
  if (!cards.length) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let posX = 0;
  let previousTime = 0;
  let isPaused = false;
  let hasFocus = false;
  let phase = 'hold';
  let phaseElapsed = 0;
  let motionStartX = 0;
  let motionTargetX = 0;
  let loopWidth = 0;
  let halfWidth = 0;
  let stepSize = 0;
  let isDragging = false;
  let hasDragged = false;
  let startX = 0;
  let startPosX = 0;
  let snapStartTime = 0;
  let snapStartX = 0;
  let snapTargetX = 0;
  let isSnapping = false;
  let autoResumeAt = 0;

  const HOLD_MS = 1500;
  const MOVE_MS = 1200;
  const SNAP_MS = 450;
  const POST_SNAP_DELAY_MS = 2500;

  function normalizePosition(value) {
    if (!halfWidth) return value;
    return ((value % halfWidth) + halfWidth) % halfWidth;
  }

  function initializeMotion() {
    const firstGroup = track.querySelector('.marquee-group');
    const groupCardCount = firstGroup ? firstGroup.querySelectorAll('.showcase-card').length : 0;
    halfWidth = firstGroup ? firstGroup.getBoundingClientRect().width : 0;
    loopWidth = halfWidth;
    stepSize = groupCardCount > 0 ? halfWidth / groupCardCount : 0;

    if (!halfWidth) return;

    const rect = viewport.getBoundingClientRect();
    const nearestIndex = findNearestCardIndex();
    const nearestRect = cards[nearestIndex].getBoundingClientRect();
    const nearestCenter = nearestRect.left + nearestRect.width / 2;
    const centerX = rect.left + rect.width / 2;
    posX = normalizePosition(posX + nearestCenter - centerX);
    track.style.transform = `translate3d(${-posX}px, 0, 0)`;
  }

  function findNearestCardIndex() {
    const rect = viewport.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    let nearestIndex = 0;
    let nearestDistance = Infinity;

    cards.forEach((card, index) => {
      const cardRect = card.getBoundingClientRect();
      const cardCenter = cardRect.left + cardRect.width / 2;
      const distance = Math.abs(cardCenter - centerX);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });

    return nearestIndex;
  }

  function updateCards() {
    const viewportCenter = viewport.clientWidth / 2;

    cards.forEach((card) => {
      const cardLayoutCenter = card.offsetLeft + card.offsetWidth / 2 - posX;
      const dist = (cardLayoutCenter - viewportCenter) / (viewport.clientWidth * 0.42);
      const clamped = Math.max(-1.8, Math.min(1.8, dist));
      const absDist = Math.abs(clamped);

      const scale = 1.12 - absDist * 0.22;
      const translateY = absDist * absDist * 38;
      const rotateZ = clamped * 3.2;
      const rotateY = clamped * -14;
      const opacity = Math.max(0.50, 1 - absDist * 0.28);
      const zIndex = Math.round(100 - absDist * 30);

      card.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${Math.max(0.76, scale).toFixed(3)}) rotateY(${rotateY.toFixed(1)}deg) rotateZ(${rotateZ.toFixed(1)}deg)`;
      card.style.opacity = opacity.toFixed(2);
      card.style.zIndex = String(zIndex);
    });
  }

  function easeInOut(progress) {
    return 0.5 - Math.cos(Math.PI * progress) / 2;
  }

  function easeOutCubic(progress) {
    return 1 - Math.pow(1 - progress, 3);
  }

  function snapToNearestCard() {
    const rect = viewport.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const nearestIndex = findNearestCardIndex();
    const nearestRect = cards[nearestIndex].getBoundingClientRect();
    const nearestCenter = nearestRect.left + nearestRect.width / 2;
    let targetOffset = nearestCenter - centerX;

    if (targetOffset > loopWidth / 2) targetOffset -= loopWidth;
    if (targetOffset < -loopWidth / 2) targetOffset += loopWidth;

    snapStartTime = performance.now();
    snapStartX = posX;
    snapTargetX = normalizePosition(posX + targetOffset);
    isSnapping = true;
  }

  function animate(time) {
    if (!previousTime) previousTime = time;
    const delta = Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;

    if (isSnapping && !reducedMotion.matches) {
      const progress = Math.min((time - snapStartTime) / SNAP_MS, 1);
      let snapDistance = snapTargetX - snapStartX;

      if (snapDistance > loopWidth / 2) snapDistance -= loopWidth;
      if (snapDistance < -loopWidth / 2) snapDistance += loopWidth;

      posX = normalizePosition(snapStartX + snapDistance * easeOutCubic(progress));

      if (progress >= 1) {
        posX = normalizePosition(snapTargetX);
        isSnapping = false;
        phase = 'hold';
        phaseElapsed = 0;
        autoResumeAt = time + POST_SNAP_DELAY_MS;
      }

      track.style.transform = `translate3d(${-posX}px, 0, 0)`;
    } else if (!reducedMotion.matches && !isPaused && !hasFocus && !isDragging && time >= autoResumeAt) {
      const elapsed = delta * 1000;

      if (phase === 'hold') {
        phaseElapsed += elapsed;
        if (phaseElapsed >= HOLD_MS) {
          phase = 'move';
          phaseElapsed = 0;
          motionStartX = posX;
          motionTargetX = posX + stepSize;
        }
      } else {
        phaseElapsed += elapsed;
        const progress = Math.min(phaseElapsed / MOVE_MS, 1);
        posX = motionStartX + (motionTargetX - motionStartX) * easeInOut(progress);

        if (progress >= 1) {
          posX = normalizePosition(motionTargetX);
          phase = 'hold';
          phaseElapsed = 0;
        }
      }

      track.style.transform = `translate3d(${-posX}px, 0, 0)`;
    }

    updateCards();
    window.requestAnimationFrame(animate);
  }

  viewport.addEventListener('mouseenter', () => {
    isPaused = true;
  });

  viewport.addEventListener('mouseleave', () => {
    isPaused = false;
  });

  viewport.addEventListener('pointerdown', (event) => {
    if (reducedMotion.matches || event.button > 0) return;

    isDragging = true;
    hasDragged = false;
    startX = event.clientX;
    startPosX = posX;
    phaseElapsed = 0;
    isSnapping = false;
    viewport.classList.add('is-dragging');
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener('pointermove', (event) => {
    if (!isDragging) return;

    const deltaX = event.clientX - startX;
    hasDragged = hasDragged || Math.abs(deltaX) > 6;
    posX = normalizePosition(startPosX - deltaX);
    track.style.transform = `translate3d(${-posX}px, 0, 0)`;
  });

  function finishDrag(event) {
    if (!isDragging) return;

    isDragging = false;
    viewport.classList.remove('is-dragging');
    if (viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
    snapToNearestCard();
  }

  viewport.addEventListener('pointerup', finishDrag);
  viewport.addEventListener('pointercancel', finishDrag);

  viewport.addEventListener('click', (event) => {
    if (!hasDragged) return;

    event.preventDefault();
    event.stopPropagation();
    hasDragged = false;
  }, true);

  viewport.addEventListener('focusin', () => {
    hasFocus = true;
  });

  viewport.addEventListener('focusout', (event) => {
    hasFocus = Boolean(event.relatedTarget && viewport.contains(event.relatedTarget));
  });

  window.addEventListener('resize', () => {
    initializeMotion();
  });

  if (reducedMotion.matches) {
    viewport.style.overflowX = 'auto';
  } else {
    initializeMotion();
  }

  window.requestAnimationFrame(animate);
})();
