(() => {
  const canvas = document.getElementById('ink');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return;                                   // plain page stays as it is
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = s => document.querySelector(s), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
  const small = Math.min(screen.width, screen.height) < 600;

  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  // Sets whichever of these uniforms the program has; textures arrive as {tex}.
  const use = (P, vals) => { gl.useProgram(P.p); let unit = 0; for (const k in P.u) { const v = vals[k]; if (v === undefined) continue; if (v && v.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(P.u[k], unit++); } else if (v.length === 4) gl.uniform4fv(P.u[k], v); else gl.uniform1f(P.u[k], v); } };
  const texture = (wrap, min) => { const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return tex; };
  const target = (w, h, wrap = gl.CLAMP_TO_EDGE, min = gl.LINEAR) => { const tex = texture(wrap, min); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h }; };
  const into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); };
  const sprite = c => { const tex = texture(gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return { tex }; };

  let P;
  try { P = { scene: prog(VS_FULL, FS_SCENE), sprite: prog(VS_SPRITE, FS_SPRITE), grass: prog(VS_GRASS, FS_GRASS), leaf: prog(VS_LEAF, FS_LEAF), gust: prog(VS_GUST, FS_GUST), ink: prog(VS_FULL, FS_INK), sheet: prog(VS_FULL, FS_SHEET), noise: prog(VS_FULL, FS_NOISE), wash: prog(VS_FULL, FS_WASH) }; }
  catch (e) { console.error(e); return; }

  // ---- painted once
  const none = gl.createVertexArray(); gl.bindVertexArray(none);
  const noise = target(512, 512, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
  into(noise); use(P.noise, {}); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, noise.tex); gl.generateMipmap(gl.TEXTURE_2D);
  const big = Math.min(small ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const washes = [0, 1, 2, 4].map(s => { const t = target(big, big / 4); into(t); use(P.wash, { uScene: s }); gl.drawArrays(gl.TRIANGLES, 0, 3); return t; });
  const px = small ? 640 : 1024, pine = sprite(Paint.pine(px)), maple = sprite(Paint.maple(px)), man = sprite(Paint.traveller(px / 2)), sitter = sprite(Paint.sitter(px / 2)), fire = sprite(Paint.fire(px / 4)), gate = sprite(Paint.gate(px));
  const wet = WetInk({ gl, prog, use, texture, noise, small, none });

  // ---- instanced strips
  const strip = (verts, inst, stride) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STATIC_DRAW);
    for (let i = 0; i < stride / 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride * 4, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
    gl.bindVertexArray(none); return { vao, n: verts.length / 2, count: inst.length / stride };
  };
  const ribbon = n => { const v = []; for (let i = 0; i <= n; i++) v.push(i / n, -1, i / n, 1); return v; };
  const R = Paint.rng(77);
  const blades = (n, sc) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const near = i / n, par = .94 + near * near * .42, x = -1.5 + R() * 4;
      const tuft = .55 + .45 * Math.sin(x * 21 + Math.sin(x * 7) * 3);
      if (sc < .5) out.push(x, par, (.022 + .055 * R() * tuft) * (1 + near * .6), .0011 + .0011 * R(), R() * 6.28, R() * .3 - .1, R(), R() > .93 ? .6 : 0);
      else out.push(x, par, (.055 + .10 * R()) * (.75 + near * .75), .0011 + .0010 * R(), R() * 6.28, R() * .3 - .1, clamp(.15 + near * .5 + R() * .4), R() > .62 ? .7 + R() * .5 : 0);
    }
    return out;
  };
  const grass = [strip(ribbon(7), blades(small ? 1500 : 3400, 0), 8), strip(ribbon(8), blades(small ? 2400 : 6000, 1), 8)];
  const four = (n, r = R) => Array.from({ length: n * 4 }, () => r());
  const leaves = strip([-1, -1, -1, 1, 1, -1, 1, 1], four(small ? 34 : 70), 4), gusts = strip(ribbon(40), four(small ? 7 : 12), 4);

  // ---- size
  let aspect = 1, S = 1, A, B, soak, soakAspect = 0, quality = 1;
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.6e6 / (w * h))) * quality;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    aspect = w / h; S = clamp(1.02 / aspect, 1, 1.75); wet.size(aspect);
    for (const t of [A, B]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
    A = target(canvas.width, canvas.height); B = target(canvas.width, canvas.height);
    if (Math.abs(aspect / (soakAspect || 9) - 1) > .15) {
      soakAspect = aspect; const m = Paint.soak(aspect); if (soak) gl.deleteTexture(soak.tex);
      soak = { tex: texture(gl.CLAMP_TO_EDGE, gl.LINEAR) }; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, m.W, m.H, 0, gl.RED, gl.FLOAT, m.data);
    }
  }

  // ---- state
  const page = document.documentElement, root = $('#journey'), one = $('.words.one'), two = $('.words.two'), three = $('.words.three'), tools = $('.tools'), jobs = $('#experience'), work = $('#projects'), end = $('.closing'), links = [...document.querySelectorAll('nav a')];
  // Section links point at the text itself in the plain page, and at a moment of the journey in the live one.
  const marks = [...document.querySelectorAll('.mark')].map(m => [m, document.getElementById(m.dataset.id)]);
  function live(on) {
    page.classList.toggle('live', on);
    for (const [m, s] of marks) { const id = m.dataset.id; (on ? s : m).removeAttribute('id'); (on ? m : s).id = id; }
    if (!on) { page.classList.remove('night', 'solid', 'canpaint', 'holding'); for (const el of [one, two, three, tools]) { el.removeAttribute('style'); el.inert = false; } }
  }
  live(true); if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  const st = { p: 0, e: 0, c: 0, q: 0, wind: 3, gust: 0, intro: still.matches ? 1 : 0, travel: null };
  const END = 1.9, span = () => (root.offsetHeight - innerHeight) / END, scrollP = () => clamp(scrollY / span(), 0, END);
  const top = el => el.getBoundingClientRect().top;
  const spots = { home: () => 0, about: () => .93 * span(), skills: () => 1.8 * span(), experience: () => scrollY + top(jobs), projects: () => scrollY + top(work), contact: () => page.scrollHeight - innerHeight };
  // Where the reader is: p along the painted journey, e and c for the two later floods, q across the reading sections
  const aim = () => ({ p: scrollP(), e: clamp((1 - top(jobs) / innerHeight) / .9), c: clamp((1 - top(end) / innerHeight) / .95), q: clamp(-top(jobs) / Math.max(1, top(end) - top(jobs))) });
  const canPaint = () => st.p > 1.62 && st.e < .3;

  let lost = false;
  function draw() {
    if (lost) return;
    const p = st.p, quiet = still.matches, ch = st.c > .5 ? 4 : st.e > .5 ? 3 : p < .5 ? 0 : p < 1.36 ? 1 : 2;
    const inkP = clamp((p - .36) / .38), liftP = clamp((p - 1.2) / .38), second = p > 1.1;
    const [from, turn, lift] = quiet ? [ch, 0, 0] : st.c > .001 ? [3, st.c, 0] : st.e > .001 ? [2, st.e, 1] : second ? [1, liftP, 1] : [0, inkP, 0];
    const base = { uAspect: aspect, uS: S, uWind: st.wind, uGust: st.gust, uPx: S / canvas.height, uIntro: st.intro, uNoise: noise };
    const strips = (P_, g, v) => { use(P_, v); gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, g.n, g.count); gl.bindVertexArray(none); };
    const scene = (t, sc, cam) => {
      const v = { ...base, uScene: [0, 1, 2, -1, 4][sc], uCam: cam, uWash: washes[[0, 1, 0, 2, 3][sc]] };
      if (sc) v.uIntro = 1;
      if (sc === 2) {
        v.uScene = 2 + tall * .20;                         // lifts the ground clear of the buttons on tall screens
        into(t); gl.disable(gl.BLEND); use(P.sheet, { ...v, uSim: wet.now(), uPix: wet.pix() }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
        const at = aspect > 1 ? aspect * .5 - .36 : .02;
        use(P.sprite, { ...v, uTex: sitter, uCloth: 1, uRect: [at, groundJS(at + .05, v.uScene) - .012, .17, .17] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        use(P.sprite, { ...v, uTex: fire, uCloth: 0, uGust: quiet ? 0 : 3 + 2.5 * Math.sin(st.wind * 14) + st.gust * 6, uRect: [at + .17, groundJS(at + .2, v.uScene) - .010, .075, .075] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        strips(P.grass, grass[0], v); return;
      }
      into(t); gl.disable(gl.BLEND); use(P.scene, v); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
      const put = (tex, x, w, cloth, sink) => { use(P.sprite, { ...v, uTex: tex, uCloth: cloth, uRect: [x, groundJS(x + w * .3, v.uScene) - sink, w, w] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      if (sc === 3) { const x = aspect > 1 ? aspect * .5 - .60 : -.27; put(gate, x, .56, 2, .024); put(man, x - .15, .15, 1, .008); }
      else if (sc === 4) { put(pine, .44, .30, 0, .02); put(man, .30, .15, 1, .006); }
      else if (sc) { put(maple, .33, .60, 0, .03); put(man, .06, .15, 1, .004); } else { put(pine, .50, .56, 0, .03); put(man, .26, .215, 1, .010); }
      strips(P.grass, grass[sc === 1 ? 1 : 0], v);
    };
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const tall = clamp((1.1 - aspect) / .5);            // tall screens frame the figure and the maple
    const cams = [tall * .12 + (quiet ? 0 : p * .95), tall * .27 + (quiet ? 0 : (p - .93) * .8), 0, quiet ? 0 : st.q * .30, tall * .16];
    if (quiet || turn < 1) scene(A, from, cams[from]);
    if (!quiet && turn > 0) scene(B, from + 1, cams[from + 1]);
    into(null); gl.disable(gl.BLEND);
    use(P.ink, { ...base, uA: A, uB: B, uSoak: soak, uInk: turn, uFade: quiet ? 0 : -1, uLift: lift, uSeed: 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    const night = quiet ? +(ch === 1) : clamp((inkP - .25) / .3) * (1 - clamp((liftP - .25) / .3)), red = quiet ? +(ch === 4) : clamp((st.c - .3) / .4);
    strips(P.gust, gusts, { ...base, uInk: Math.max(night, red) }); strips(P.leaf, leaves, { ...base, uCam: p, uPale: red, uSize: S > 1 ? 1.35 : 1 });

    // words travel with the wind
    const later = st.e > .5, out = quiet ? +(ch > 0) : clamp((p - .16) / .18), inn = quiet ? +(ch === 1) : ease(clamp((p - .74) / .13)) * (1 - clamp((p - 1.06) / .14)), last = quiet ? +(ch >= 2) : ease(clamp((p - 1.58) / .13));
    one.style.opacity = 1 - out; one.style.transform = `translateX(${out * out * 14}vw)`; one.inert = out > .6;
    two.style.opacity = inn; two.style.transform = `translateX(${(inn - 1) * (second ? -14 : 6)}vw)`; two.inert = inn < .4;
    three.style.opacity = tools.style.opacity = last; three.style.transform = `translateX(${(last - 1) * 6}vw)`; three.inert = tools.inert = last < .4 || later;
    page.classList.toggle('canpaint', canPaint()); if (!canPaint()) pickUp(false);
    page.classList.toggle('night', quiet ? ch === 1 || ch === 4 : (inkP > .52 && liftP < .55) || st.c > .55);
    page.classList.toggle('solid', st.e > .75 && work.getBoundingClientRect().bottom > 60);
    const here = ch === 3 && top(work) < innerHeight * .5 ? 'projects' : ['home', 'about', 'skills', 'experience', 'contact'][ch]; for (const a of links) a.setAttribute('aria-current', a.dataset.to === here);
  }

  // ---- loop, with a quality step-down on slow machines
  let last = 0, acc = 0, frames = 0, raf = 0;
  const stats = { ms: 0 };
  // Drop resolution only while it actually helps; a capped refresh rate is not a slow GPU.
  let before = 0, settled = false;
  function adapt(ms) {
    if (settled) return;
    if (before && ms > before * .9) { quality /= .8; settled = true; size(); }
    else if (ms > 24 && quality > .5) { before = ms; quality *= .8; size(); }
    else if (before) settled = true;
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
    if (st.travel) {
      const t = clamp((now - st.travel.t0) / st.travel.ms), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      scrollTo(0, st.travel.from + (st.travel.to() - st.travel.from) * e);
      st.gust = Math.max(st.gust, Math.sin(t * Math.PI) * .9); if (t >= 1) st.travel = null;
    }
    const to = aim(); for (const k in to) st[k] += (to[k] - st[k]) * (1 - Math.exp(-dt * 7)); if (to.e === 0 && st.e < .004) st.e = 0; if (to.c === 0 && st.c < .004) st.c = 0;
    if (!page.classList.contains('loading')) st.intro = Math.min(1, st.intro + dt / 2.6); st.gust *= Math.exp(-dt * 1.1); st.wind += dt * (.32 + st.gust * 1.5);
    if (canPaint()) { if (!greeted && st.p > 1.72) { greeted = true; if (aspect > 1) wet.bamboo(aspect); } wet.tick(dt); }
    draw();
    if (raw < 200) { acc += raw; if (++frames === 50) { stats.ms = acc / frames; adapt(stats.ms); acc = frames = 0; } }
  }
  const run = () => { cancelAnimationFrame(raf); if (lost) return; if (still.matches) { st.intro = 1; Object.assign(st, aim()); st.gust = 0; draw(); } else if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  function travel(name) {
    const to = spots[name]; if (still.matches) { scrollTo(0, to()); return; }
    st.travel = { from: scrollY, to, t0: performance.now(), ms: Math.min(3600, 900 + Math.abs(to() - scrollY) * .6) };
  }
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-to]');
    if (lost) { if (go?.matches('button')) document.getElementById(go.dataset.to).scrollIntoView(); }
    else if (go) { e.preventDefault(); travel(go.dataset.to); } else if (!canPaint()) st.gust = 1;
  });
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { st.travel = null; }, { passive: true });

  // ---- painting: a mouse or pen just draws; touch asks first, so scrolling is never trapped
  let greeted = false, stroke = null;
  const holdBtn = $('#hold'), redBtn = $('#red');
  function pickUp(on) { if (page.classList.contains('holding') === on) return; page.classList.toggle('holding', on); holdBtn.setAttribute('aria-pressed', on); holdBtn.textContent = on ? 'Put down the brush' : 'Pick up the brush'; }
  const point = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.height, 1 - (e.clientY - b.top) / b.height]; };
  const soaking = () => { if (still.matches) { let left = 600; const go = () => { if (!still.matches) return; wet.tick(1 / 60); draw(); if (--left > 0 && wet.busy()) raf = requestAnimationFrame(go); }; cancelAnimationFrame(raf); raf = requestAnimationFrame(go); } };
  canvas.addEventListener('pointerdown', e => {
    if (!canPaint() || e.button || (e.pointerType === 'touch' && !page.classList.contains('holding'))) return;
    e.preventDefault(); greeted = true; wet.stop(); canvas.setPointerCapture(e.pointerId);
    stroke = { id: e.pointerId, at: point(e), t: e.timeStamp, r: .006, seed: Math.random(), run: 0 }; wet.dab(stroke.at, stroke.at, .006, .006, 0, stroke.seed); soaking();
  });
  canvas.addEventListener('pointermove', e => {
    if (!stroke || e.pointerId !== stroke.id) return;
    for (const q of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) {
      const to = point(q), len = Math.hypot(to[0] - stroke.at[0], to[1] - stroke.at[1]); if (len < .002) continue;
      const v = len / Math.max(1, q.timeStamp - stroke.t) * 1000;                       // screen heights per second
      const press = q.pointerType === 'pen' ? .4 + q.pressure * 1.2 : 1, r = stroke.r + (clamp(.020 - v * .0045, .0045, .020) * press - stroke.r) * .3;
      wet.dab(stroke.at, to, stroke.r, r, clamp(.12 + (v - .5) / 2.2), stroke.seed, stroke.run); stroke.run += len; stroke.at = to; stroke.t = q.timeStamp; stroke.r = r;
    }
    soaking();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (stroke && e.pointerId === stroke.id) stroke = null; });
  holdBtn.addEventListener('click', () => pickUp(!page.classList.contains('holding')));
  $('#bamboo').addEventListener('click', () => { greeted = true; if (aspect <= 1 && matchMedia('(pointer: coarse)').matches) pickUp(true); wet.bamboo(aspect); soaking(); });
  $('#blow').addEventListener('click', () => { wet.blow(); st.gust = 1; soaking(); });
  redBtn.addEventListener('click', () => { wet.red = !wet.red; redBtn.setAttribute('aria-pressed', wet.red); });
  $('#clear').addEventListener('click', () => { greeted = true; wet.clear(); if (still.matches) draw(); });

  let mx = 0; addEventListener('pointermove', e => { st.gust = Math.min(1, st.gust + Math.min(.05, Math.abs(e.clientX - mx) / 4000)); mx = e.clientX; }, { passive: true });
  addEventListener('scroll', () => { if (still.matches) run(); }, { passive: true });
  document.addEventListener('visibilitychange', run); still.addEventListener('change', run);
  new ResizeObserver(() => { size(); if (still.matches) run(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => { lost = true; cancelAnimationFrame(raf); st.travel = null; live(false); });

  size(); Object.assign(st, aim()); run();
  // For local testing: jump to an exact moment and hold it.
  if (location.hostname === 'localhost') window.inkTest = { stats, st, wet, hold(p, intro = 1) { cancelAnimationFrame(raf); st.travel = null; scrollTo(0, p * span()); Object.assign(st, aim()); st.p = p; st.intro = intro; draw(); }, resume: run, draw, get quality() { return quality; }, gl };
})();
