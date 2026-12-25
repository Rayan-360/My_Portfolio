// Everything painted once on the CPU: brush sprites, and the map of how ink soaks into paper.
const Paint = (() => {
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.scale(n, n); g.lineCap = g.lineJoin = 'round'; return [c, g]; };

  const spline = (p, n) => {
    const out = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        out.push([f(0), f(1)]);
      }
    }
    out.push(p[p.length - 1]); return out;
  };

  // One stroke = many bristles, each running dry at its own moments.
  function brush(g, r, pts, w0, w1, color, { dry = .25, n = 16, alpha = .8 } = {}) {
    const s = spline(pts, 14), N = s.length - 1;
    // Strong strokes vary by bristle tone, not opacity, so overlapping segments leave no seams.
    const solid = alpha > .75, rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    g.strokeStyle = color;
    for (let b = 0; b < n; b++) {
      const o = (b / (n - 1) - .5) * 2, wob = r() * 9, lift = Math.pow(r(), 2) * .17;
      if (solid) g.strokeStyle = `rgb(${rgb.map(v => Math.round(v + (190 - v) * lift))})`;
      let on = true, left = 4 + r() * 12;
      for (let i = 0; i < N; i++) {
        const t = i / N;
        if (--left < 0) { on = r() > dry * (.4 + t * 1.2); left = 2 + r() * 9; }
        if (!on) continue;
        const [x, y] = s[i], [X, Y] = s[i + 1], L = Math.hypot(X - x, Y - y) || 1;
        const w = (w0 + (w1 - w0) * t) * (1 + .18 * Math.sin(t * 17 + wob * .2)), nx = -(Y - y) / L, ny = (X - x) / L;
        g.globalAlpha = solid ? 1 : alpha * (.55 + .45 * r());
        g.lineWidth = Math.max(.0008, w * 2.6 / n);
        const k = o * w * .5;
        g.beginPath(); g.moveTo(x + nx * k, y + ny * k); g.lineTo(X + nx * k, Y + ny * k); g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  function pine(size) {
    const [c, g] = canvas(size), r = rng(11), ink = '#101216';
    const pad = (cx, cy, rx, ry) => {
      for (let i = 0; i < 16; i++) {
        const a = r() * 6.28, q = Math.sqrt(r()) * .75;
        g.globalAlpha = .1; g.fillStyle = '#22262c'; g.beginPath();
        g.ellipse(cx + Math.cos(a) * q * rx, cy + Math.sin(a) * q * ry, rx * .38, ry * .5, 0, 0, 7); g.fill();
      }
      const count = Math.round(rx * 2300);
      for (let i = 0; i < count; i++) {
        const a = r() * 6.28, q = Math.sqrt(r()), x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry * (Math.sin(a) > 0 ? .55 : 1);
        g.strokeStyle = r() > .8 ? '#4a5057' : ink; g.lineWidth = .0013 + r() * .0012;
        for (let k = 0; k < 5; k++) {
          const th = -1.57 + .35 + (k - 2) * .36 + (r() - .5) * .3, l = .014 + r() * .02;
          g.globalAlpha = .45 + r() * .5; g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + Math.cos(th) * l * .6, y + Math.sin(th) * l * .6, x + Math.cos(th) * l + .005, y + Math.sin(th) * l); g.stroke();
        }
      }
      g.globalAlpha = 1;
    };
    const B = (p, a, b, o) => brush(g, r, p, a, b, ink, o);
    B([[.31, .67], [.44, .6], [.6, .605], [.76, .62]], .026, .006, { n: 9 });
    B([[.37, .5], [.52, .45], [.7, .46], [.86, .45]], .026, .005, { n: 9 });
    B([[.45, .41], [.36, .345], [.26, .35], [.17, .33]], .02, .005, { n: 8 });
    B([[.3, .73], [.22, .68], [.13, .68]], .016, .004, { n: 7 });
    B([[.25, 1.0], [.335, .85], [.29, .67], [.36, .5], [.5, .36], [.58, .24], [.7, .19]], .085, .012, { n: 30, dry: .3, alpha: .85 });
    B([[.27, 1.0], [.35, .85], [.305, .67], [.37, .5]], .04, .02, { n: 14, dry: .1, alpha: .9 });
    [[.72, .59, .15, .042], [.55, .575, .09, .03], [.82, .425, .14, .045], [.62, .42, .12, .038], [.2, .315, .12, .038], [.34, .32, .07, .026],
     [.13, .665, .07, .026], [.66, .17, .16, .05], [.52, .23, .1, .036], [.8, .19, .09, .03]].forEach(p => pad(...p));
    return c;
  }

  function maple(size) {
    const [c, g] = canvas(size), r = rng(5), ink = '#0b0d11';
    const B = (p, a, b, n = 10) => brush(g, r, p, a, b, ink, { n, dry: .12, alpha: .95 });
    B([[.44, 1.0], [.47, .86], [.44, .72], [.49, .58], [.52, .42], [.56, .25]], .07, .01, 26);
    B([[.45, .72], [.36, .6], [.25, .53], [.15, .5]], .03, .005);
    B([[.48, .62], [.62, .52], [.75, .49], [.88, .5]], .032, .005);
    B([[.5, .5], [.4, .36], [.34, .26]], .024, .004);
    B([[.52, .44], [.66, .33], [.76, .26]], .022, .004);
    const ramp = ['#2c080c', '#4d0c11', '#74110f', '#98181a', '#b5231d', '#cf4030'];
    const masses = [[.2, .49, .15, .09], [.33, .38, .16, .1], [.36, .24, .15, .09], [.55, .2, .18, .11], [.73, .27, .15, .09], [.68, .41, .15, .08], [.83, .48, .13, .08], [.5, .36, .13, .08], [.3, .56, .09, .04]];
    for (let pass = 0; pass < 3; pass++) for (const [cx, cy, rx, ry] of masses) {
      const count = rx * [3600, 3200, 1700][pass];
      for (let i = 0; i < count; i++) {
        const a = r() * 6.28, q = Math.pow(r(), .55) * (1.06 + .25 * r() * r());
        const x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry - pass * .008, up = 1 - (y - cy + ry) / (2 * ry);
        g.fillStyle = ramp[Math.max(0, Math.min(5, Math.floor(pass * 1.0 + up * 2.6 + r() * 1.5 - .4)))];
        g.globalAlpha = .55 + r() * .45;
        const l = .004 + r() * .007, th = r() * 6.28;
        for (let k = 0; k < 3; k++) {
          const p = th + (k - 1) * .85, m = k === 1 ? l : l * .72;
          g.beginPath(); g.ellipse(x + Math.cos(p) * m * .7, y + Math.sin(p) * m * .7, m, m * .3, p, 0, 7); g.fill();
        }
      }
    }
    g.globalAlpha = 1; return c;
  }

  function traveller(size) {
    const [c, g] = canvas(size), r = rng(3), ink = '#0f1115';
    const fill = (pts, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); spline(pts, 10).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (r() - .5) * .003, y + (r() - .5) * .003)); g.fill(); g.globalAlpha = 1; };
    brush(g, r, [[.27, .7], [.25, .82], [.255, .955], [.29, .965]], .05, .03, ink, { dry: .05 });
    brush(g, r, [[.35, .7], [.37, .83], [.36, .955], [.4, .965]], .05, .03, ink, { dry: .05 });
    brush(g, r, [[.37, .47], [.22, .56], [.04, .63]], .018, .012, ink, { n: 6, dry: 0 });
    fill([[.25, .21], [.21, .3], [.2, .45], [.17, .62], [.15, .77], [.2, .75], [.235, .8], [.28, .765], [.33, .82], [.38, .775], [.45, .83], [.5, .775], [.6, .79], [.53, .68], [.46, .52], [.41, .34], [.365, .21], [.25, .21]], ink);
    // dry strokes inside the cloak so it reads as brushed cloth
    for (const [a, b] of [[.27, .24], [.31, .33], [.345, .45]]) brush(g, r, [[a, .28], [a - .005, .5], [b, .74]], .012, .02, '#4b5159', { n: 6, dry: .55, alpha: .5 });
    fill([[.3, .085], [.24, .135], [.1, .225], [.2, .243], [.32, .247], [.44, .24], [.53, .222], [.38, .135], [.3, .085]], ink);
    brush(g, r, [[.29, .11], [.22, .17], [.15, .215]], .008, .014, '#666c74', { n: 5, dry: .5, alpha: .6 });
    brush(g, r, [[.32, .11], [.39, .17], [.46, .215]], .008, .012, '#666c74', { n: 5, dry: .5, alpha: .5 });
    brush(g, r, [[.31, .275], [.45, .3], [.62, .265], [.8, .31], [.97, .27]], .042, .012, '#a81a1b', { n: 14, dry: .12, alpha: .95 });
    brush(g, r, [[.32, .285], [.46, .34], [.62, .335], [.76, .385], [.88, .37]], .032, .008, '#7d1216', { n: 11, dry: .15, alpha: .95 });
    return c;
  }

  function sitter(size) {
    const [c, g] = canvas(size), r = rng(8), ink = '#0f1115';
    const fill = pts => { g.fillStyle = ink; g.beginPath(); spline(pts, 10).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (r() - .5) * .004, y + (r() - .5) * .004)); g.fill(); };
    fill([[.25, .42], [.19, .55], [.15, .72], [.06, .86], [.05, .95], [.2, .97], [.4, .96], [.58, .97], [.6, .88], [.49, .8], [.44, .64], [.4, .5], [.37, .42], [.25, .42]]);
    for (const [a, b] of [[.27, .2], [.32, .36], [.36, .5]]) brush(g, r, [[a, .48], [(a + b) / 2, .7], [b, .92]], .014, .024, '#555b63', { n: 6, dry: .5, alpha: .5 });
    fill([[.31, .24], [.25, .3], [.08, .41], [.2, .44], [.32, .45], [.45, .437], [.56, .41], [.4, .3], [.31, .24]]);
    brush(g, r, [[.3, .27], [.22, .34], [.14, .4]], .008, .014, '#666c74', { n: 5, dry: .5, alpha: .6 });
    brush(g, r, [[.33, .48], [.47, .5], [.62, .46], [.78, .5], [.93, .47]], .042, .012, '#a81a1b', { n: 14, dry: .12, alpha: .95 });
    return c;
  }

  // A timber mountain gate under one heavy roof.
  function gate(size) {
    const [c, g] = canvas(size), r = rng(31), ink = '#0f1115', B = (p, a, b, o) => brush(g, r, p, a, b, ink, o);
    const fill = pts => { g.fillStyle = ink; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (r() - .5) * .003, y + (r() - .5) * .003)); g.fill(); };
    for (const x of [.24, .40, .60, .76]) B([[x, .40], [x + .002, .68], [x, .955]], .040, .046, { n: 16, dry: .12 });
    for (const x of [.24, .40, .60, .76]) B([[x - .04, .955], [x + .04, .955]], .035, .035, { n: 10, dry: .05 });
    B([[.17, .505], [.5, .500], [.83, .505]], .030, .030, { n: 14, dry: .1 });
    B([[.20, .565], [.5, .562], [.80, .565]], .018, .018, { n: 9, dry: .15 });
    B([[.10, .425], [.5, .432], [.90, .425]], .040, .040, { n: 18, dry: .05 });
    for (let i = 0; i < 17; i++) { const x = .14 + i * .045; B([[x, .40], [x, .455]], .013, .013, { n: 5, dry: .05 }); }
    const left = spline([[.25, .135], [.21, .235], [.13, .325], [.005, .375]], 14), eave = spline([[.005, .375], [.10, .412], [.30, .400], [.5, .398], [.70, .400], [.90, .412], [.995, .375]], 12), right = left.map(([x, y]) => [1 - x, y]).reverse();
    fill([...left, ...eave, ...right]);
    B([[.22, .135], [.5, .142], [.78, .135]], .040, .040, { n: 14, dry: .05 });
    B([[.215, .150], [.225, .095]], .030, .012, { n: 8 }); B([[.785, .150], [.775, .095]], .030, .012, { n: 8 });
    for (let i = 0; i < 23; i++) { const u = i / 22, x0 = .27 + u * .46, x1 = .06 + u * .88; brush(g, r, [[x0, .165], [(x0 * .62 + x1 * .38), .28], [x1, .385]], .004, .008, '#59616a', { n: 4, dry: .5, alpha: .55 }); }
    fill([[.445, .455], [.555, .455], [.55, .545], [.45, .545]]); brush(g, r, [[.47, .50], [.53, .50]], .05, .05, '#a81a1b', { n: 12, dry: .15 });
    return c;
  }

  function fire(size) {
    const [c, g] = canvas(size), r = rng(21);
    for (const [x0, y0, x1, y1] of [[.2, .95, .75, .84], [.25, .84, .82, .95], [.32, .93, .66, .93]]) brush(g, r, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2 + .01], [x1, y1]], .07, .055, '#101216', { n: 12, dry: .1 });
    [[.36, .5, .3], [.62, .46, .7], [.5, .16, .54], [.44, .36, .4], [.56, .34, .62]].forEach(([x, y, m], i) => brush(g, r, [[.5 + (x - .5) * .4, .86], [m, .68], [x + .03, (y + .62) / 2], [x, y]], .15, .006, ['#7d1216', '#7d1216', '#a81a1b', '#c9291f', '#c9291f'][i], { n: 14, dry: .1 }));
    return c;
  }

  // Arrival time of ink at every point: shortest path through paper fibres of uneven
  // resistance (Dijkstra), starting from one long brush stroke and a few splashes.
  function soak(aspect) {
    const W = aspect > 1 ? 480 : Math.round(480 * aspect), H = aspect > 1 ? Math.round(480 / aspect) : 480, M = W * H, r = rng(29);
    const lat = new Float32Array(65536).map(() => r());
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => lat[(a & 255) | (b & 255) << 8]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
    const cost = new Float32Array(M), T = new Float32Array(M).fill(1e9);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const big = vn(x * .022 + 9, y * .022), mid = vn(x * .075, y * .075 + 40), fib = Math.abs(2 * vn(x * .23 + 3, y * .23) - 1);
      cost[y * W + x] = Math.exp((big - .5) * 1.7 + (mid - .5) * 2.4 + (fib - .4) * 2.6);
    }
    const hk = new Float32Array(M * 8), hv = new Int32Array(M * 8); let n = 0;
    const push = (k, v) => { let i = n++; while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const top = hv[0], k = hk[--n], v = hv[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; return top; };
    const R = Math.min(W, H), seed = (cx, cy, rad, t) => { for (let y = Math.max(0, cy - rad | 0); y < Math.min(H, cy + rad); y++) for (let x = Math.max(0, cx - rad | 0); x < Math.min(W, cx + rad); x++) { const d = Math.hypot(x - cx, y - cy); if (d < rad) { const k = t + d * .25, i = y * W + x; if (k < T[i]) { T[i] = k; push(k, i); } } } };
    for (let i = 0; i <= 160; i++) { const s = i / 160; seed((-.03 + 1.06 * s) * W, (.34 + .27 * s + .1 * Math.sin(s * 6.5)) * H, R * (.028 + .03 * Math.sin(s * 3.1) + .012 * Math.sin(s * 23)), s * R * .42); }
    for (let i = 0; i < 9; i++) seed(r() * W, r() * H, R * (.004 + r() * .012), R * (.25 + r() * .35));
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]], done = new Uint8Array(M);
    while (n) {
      const i = pop(); if (done[i]) continue; done[i] = 1; const x = i % W, y = i / W | 0;
      for (const [a, b, l] of D) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, k = T[i] + cost[j] * l; if (k < T[j]) { T[j] = k; push(k, j); } }
    }
    const top = Float32Array.from(T).sort()[Math.floor(M * .995)];
    for (let i = 0; i < M; i++) T[i] = Math.min(1.1, T[i] / top);
    return { data: T, W, H };
  }
  return { rng, pine, maple, traveller, sitter, fire, gate, soak };
})();
