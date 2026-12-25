// Loader: a drop of ink waits while the page gets ready, then one brush stroke closes the ring and the painting begins.
(() => {
  const page = document.documentElement, box = document.querySelector('.loader'), c = box.querySelector('canvas'), g = c.getContext('2d');
  const done = () => { page.classList.remove('loading'); box.classList.add('gone'); setTimeout(() => box.remove(), 700); };
  const ready = Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]);
  if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) { ready.then(done); return; }
  const r = Paint.rng(12), size = c.width, mid = size / 2, start = 2.1, full = 5.95, bristles = [];
  for (let i = 0; i < 64; i++) { const u = r() * 2 - 1; bristles.push({ u, w: 1.5 + r() * 5, a: .35 + r() * .6, end: 1 - Math.abs(u) * .10 - r() * r() * .32, gap: r() < .3 ? .45 + r() * .4 : 2 }); }
  let at = 0, t0 = 0;
  function stroke(now) {
    t0 ||= now; const t = Math.min(1, (now - t0) / 1050), to = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    for (let s = at; s < to; s += .006) for (const b of bristles) {
      const e = Math.min(to, s + .009); if (s > b.end || (s > b.gap && s < b.gap + .09)) continue;
      const body = Math.min(1, .35 + s * 7) * (1 - s * .45), R = mid * .70 + b.u * mid * .105 * body + Math.sin(s * 5) * mid * .022;
      g.strokeStyle = `rgba(18,20,24,${b.a})`; g.lineWidth = b.w * (1 - s * .35); g.beginPath(); for (const [k, go] of [[s, 'moveTo'], [e, 'lineTo']]) g[go](mid + Math.cos(start + k * full) * R, mid + Math.sin(start + k * full) * R); g.stroke();
    }
    at = to; if (t < 1) requestAnimationFrame(stroke); else setTimeout(done, 160);
  }
  ready.then(() => requestAnimationFrame(stroke));
})();
