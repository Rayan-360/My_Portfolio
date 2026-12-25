// Wet ink on paper. One texture holds black pigment, red pigment and water; pigment only
// travels where there is water, so a stroke keeps creeping until it dries, then stays put.
const FS_DAB = HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uNoise;uniform vec4 uSeg,uTip;uniform float uAspect,uRed,uRun;
void main(){
  vec2 p=vec2(uv.x*uAspect,uv.y),a=uSeg.xy,d=uSeg.zw-a;float L=max(length(d),1e-5);vec2 dir=d/L;
  float t=clamp(dot(p-a,dir)/L,0.,1.),r=mix(uTip.x,uTip.y,t);vec2 q=p-a-d*t;
  float dist=length(q)+(texture(uNoise,p*4.).g-.5)*r*.30;
  if(dist>r)discard;
  float side=dot(p-a,vec2(-dir.y,dir.x))/r;
  float hair=texture(uNoise,vec2(side*.30+uTip.w,uTip.w*3.+(uRun+dot(p-a,dir))*.45)).g;       // bristles running dry
  float k=smoothstep(r,r*.72,dist)*mix(1.,smoothstep(.44,.56,hair),uTip.z);
  float load=(.75+.5*texture(uNoise,p*2.).r)*k*mix(1.,.8+.4*smoothstep(.4,.6,hair),1.-uTip.z);
  o=vec4(load*(1.-uRed),load*uRed,k*mix(.80,.30,uTip.z),0.);
}`;
const FS_SOAK = HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uSim,uNoise;uniform vec4 uPix;uniform float uAspect,uBlow;
float fibre(vec2 p){p.x*=uAspect;return .035+1.3*smoothstep(.46,.66,texture(uNoise,p*3.7).g)*smoothstep(.3,.7,texture(uNoise,p*vec2(2.,3.)+.4).b);}
void main(){
  vec4 s=texture(uSim,uv);
  if(uBlow>.4)s.b=max(s.b,min(.45,(s.r+s.g)*.6));                     // a gust loosens ink that has dried
  if(uBlow>.002){                                                       // then drags it along, leaving a stain behind
    float gustiness=smoothstep(.40,.66,texture(uNoise,vec2(uv.x*.25,uv.y*3.1)).g);
    vec2 v=vec2(1.,(texture(uNoise,uv*2.).r-.42)*.7)*uPix.xy*uBlow*(.15+2.4*gustiness);
    vec4 m=texture(uSim,uv-v);if(uBlow>.4)m.b=max(m.b,min(.45,(m.r+m.g)*.6));float mob=smoothstep(.05,.35,m.b);
    s.rg=mix(s.rg,max(s.rg*.9988,m.rg*mix(.955,.985,gustiness)),mob);s.b=mix(s.b,max(m.b,s.b*.96),mob);
  }
  vec4 f=vec4(0.);
  for(int i=0;i<4;i++){
    vec2 d=(i<2?vec2(float(i*2-1),0.):vec2(0.,float(i*2-5)))*uPix.xy;
    vec4 n=texture(uSim,uv+d);
    float g=fibre(uv+d*.5)*smoothstep(.02,.16,max(s.b,n.b));
    f+=(n-s)*g*vec4(.10,.10,.15,0.);
  }
  s+=f;s.b=max(0.,s.b-.0007-s.b*.0035);
  o=max(s,0.);
}`;

const WetInk = ({ gl, prog, use, texture, noise, small, none }) => {
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
  const dabP = prog(VS_FULL, FS_DAB), soakP = prog(VS_FULL, FS_SOAK), rand = Paint.rng(4);
  let a, b, w = 0, h = 0, aspect = 1, blow = 0, life = 0, carry = 0, queue = [], script = [], clock = 0;
  const buffer = () => {
    const tex = texture(gl.CLAMP_TO_EDGE, gl.LINEAR), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { tex, fb };
  };
  const pass = t => { gl.bindVertexArray(none); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, w, h); };
  const pix = () => [1 / w, 1 / h, 0, 0];
  const self = {
    red: false, now: () => a, pix, busy: () => life > 0 || queue.length > 0 || script.length > 0,
    size(asp) {
      if (a && Math.abs(asp / aspect - 1) < .02) return;                       // keep the painting through small resizes
      aspect = asp; const long = small ? 720 : 1280; w = Math.round(asp > 1 ? long : long * asp); h = Math.round(asp > 1 ? long / asp : long);
      for (const t of [a, b]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      a = buffer(); b = buffer(); script = []; queue = [];
    },
    dab(p, q, r0, r1, dry, s = 0, run = 0, red = self.red) { queue.push([p, q, r0, r1, dry, red, s, run]); },
    blow() { blow = 1; life = 8; },
    stop() { script = []; },
    clear() { script = []; queue = []; life = 0; blow = 0; for (const t of [a, b]) { pass(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } },
    // A first lesson in ink painting, brushed at a human pace.
    bamboo(asp) {
      const wide = asp > 1, H = wide ? .66 : .31, y0 = wide ? .13 : .225, x0 = wide ? asp * .63 : asp * .62; let t = 0; script = []; clock = 0;
      const add = (pts, rad, ms, dry = 0) => { const s0 = rand(); let run = 0; const n = Math.max(4, Math.ceil(ms / 14)), at = k => { const f = k / n * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]; };
        for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1); script.push({ t: t + ms * k / n, s: [p, q, rad(k / n), rad((k + 1) / n), dry, false, s0, run] }); run += Math.hypot(q[0] - p[0], q[1] - p[1]); } t += ms + 70; };
      const stalk = (x, lean, r, joints, top) => { for (let i = 0; i < joints; i++) { const u = i / joints, v = (i + .90) / joints, X = q => x + lean * q * q * H; add([[X(u * top), y0 + u * top * H], [X(v * top), y0 + v * top * H]], k => r * H * (1 - .3 * u) * (.92 + .45 * Math.pow(Math.abs(2 * k - 1), 6)), 230, .55); } return q => [x + lean * q * q * H, y0 + q * H]; };
      const s1 = stalk(x0, .16, .0165, 5, 1), s2 = stalk(x0 + .13 * H, .05, .0095, 5, .74);
      const leaves = (at, n, base) => { for (let i = 0; i < n; i++) { const th = base + (i - (n - 1) / 2) * .42 + (rand() - .5) * .2, L = H * (.12 + rand() * .13), dx = Math.cos(th), dy = Math.sin(th), o = [at[0] + dx * .012, at[1] + dy * .012]; add([o, [o[0] + dx * L * .5, o[1] + dy * L * .5 + L * .03], [o[0] + dx * L, o[1] + dy * L]], k => H * (.0012 + .034 * Math.pow(k, .55) * Math.pow(1 - k, 1.05)), 130, .12); } };
      leaves(s1(.99), 4, -.35); leaves(s1(.8), 3, -2.6); leaves(s1(.62), 4, -.5); leaves(s2(.74), 4, -.55); leaves(s2(.45), 3, -.6);
    },
    tick(dt) {
      clock += dt * 1000; while (script.length && script[0].t <= clock) queue.push(script.shift().s);
      if (queue.length) {
        pass(a); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
        for (const [p, q, r0, r1, dry, red, s, run] of queue.splice(0, 40)) { use(dabP, { uNoise: noise, uAspect: aspect, uRed: red ? 1 : 0, uSeg: [...p, ...q], uTip: [r0, r1, dry, s], uRun: run }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.blendEquation(gl.FUNC_ADD); life = 8;
      }
      if (blow > 0) blow = Math.max(0, blow - dt / 1.6);
      if (life <= 0) return; life -= dt; carry = Math.min(4, carry + dt * 120); gl.disable(gl.BLEND);
      for (; carry >= 1; carry--) { pass(b); use(soakP, { uSim: a, uNoise: noise, uPix: pix(), uAspect: aspect, uBlow: blow * 1.5 }); gl.drawArrays(gl.TRIANGLES, 0, 3); [a, b] = [b, a]; }
    }
  };
  return self;
};
