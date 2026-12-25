// The cursor itself is a CSS image, so it never lags. This adds the thin stroke of ink that follows it and dries.
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)'), page = document.documentElement, LIFE = 380;
  const c = document.createElement('canvas'), g = c.getContext('2d'); if (!g) return;
  c.id = 'trail'; c.setAttribute('aria-hidden', 'true'); document.body.append(c);
  const size = () => { c.width = innerWidth; c.height = innerHeight; }; size(); addEventListener('resize', size);
  let pts = [], raf = 0;
  function draw(now) {
    raf = 0; g.clearRect(0, 0, c.width, c.height); pts = pts.filter(p => now - p.t < LIFE); if (pts.length < 2) return;
    g.strokeStyle = page.classList.contains('night') ? '#ecebe4' : '#14161a'; g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], left = Math.max(0, 1 - (now - b.t) / LIFE);
      g.globalAlpha = left * .5; g.lineWidth = .6 + left * 5 / (1 + Math.hypot(b.x - a.x, b.y - a.y) / 45); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    g.globalAlpha = 1; raf = requestAnimationFrame(draw);
  }
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || still.matches || page.classList.contains('canpaint')) return;   // on the Skills paper the real ink takes over
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) pts.push({ x: q.clientX, y: q.clientY, t: performance.now() });
    raf ||= requestAnimationFrame(draw);
  }, { passive: true });
})();
