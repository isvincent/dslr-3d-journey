// 觀景窗與拍照模擬：景深、動態模糊、曝光、雜訊、閃光同步都依照實際公式
import * as THREE from 'three';
import { S, V, app, clamp, LIGHT_EV, evDiff } from './kit.js';

const FS = new THREE.PlaneGeometry(2, 2), OC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 各時段把場景亮度換算到「標準曝光＝1」的增益
const BASE = { day: .62, dusk: .78, night: 1.55 };

export function buildPhoto(renderer, scene) {
  const cam = new THREE.PerspectiveCamera(27, 1.5, .15, 460);
  const P = { cam, yaw: 0, pitch: .012, last: null };
  const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
  const withDepth = (w, h) => { const r = mk(w, h, { depthBuffer: true }); r.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return r; };
  const out8 = (w, h) => { const r = mk(w, h, { type: THREE.UnsignedByteType }); r.texture.colorSpace = THREE.SRGBColorSpace; return r; };
  const LW = 360, LH = 240, live = { s: withDepth(LW, LH), d: mk(LW, LH), o: out8(LW, LH), w: LW, h: LH };
  P.tex = live.o.texture;
  const q = m => { const s = new THREE.Scene(); const o = new THREE.Mesh(FS, m); o.frustumCulled = false; s.add(o); return s; };
  const raw = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });

  // 景深：依薄透鏡公式求每個像素的模糊圓，再以黃金角螺旋取樣
  const dofM = raw(`varying vec2 u;uniform sampler2D tC,tD;uniform float near,far,f,N,s,aspect,H;uniform int cnt;
    float lin(vec2 p){float z=texture2D(tD,p).x;return near*far/(far-z*(far-near));}
    float coc(float d){float A=f/N;return clamp(abs(A*(d-s)/d*f/(s*1000.-f))/24.*.5,0.,.05);}
    void main(){float cd=lin(u),cc=coc(cd);vec3 c=min(texture2D(tC,u).rgb,vec3(14.));float n=1.,px=1./H;
      float A=f/N;float R=min(.05,max(A*f/(s*1000.-f)/24.*.5*1.15,cc));
      if(R>px*.7){for(int i=1;i<140;i++){if(i>=cnt)break;float r=R*sqrt(float(i)/float(cnt)),a=float(i)*2.39996;vec2 p=u+vec2(cos(a)/aspect,sin(a))*r;
        float d=lin(p),k=coc(d);if(d>cd)k=min(k,cc*2.);float m=smoothstep(r-px,r+px,k);c+=mix(c/n,min(texture2D(tC,p).rgb,vec3(14.)),m);n+=1.;}}
      gl_FragColor=vec4(c/n,1.);}`,
    { tC: { value: null }, tD: { value: null }, near: { value: cam.near }, far: { value: cam.far }, f: { value: 50 }, N: { value: 5.6 }, s: { value: 6 }, aspect: { value: 1.5 }, H: { value: 240 }, cnt: { value: 40 } });
  const addM = raw('varying vec2 u;uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(texture2D(t,u).rgb*k,1.);}', { t: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
  // 顯影：增益、周邊減光、散粒雜訊＋讀出雜訊、飽和
  const devM = raw(`varying vec2 u;uniform sampler2D t,tF,tE;uniform float g,gf,iso,vig,seed,lo,hi,dark;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float ga(vec2 p){return h(p)+h(p+17.3)+h(p+41.7)-1.5;}
    void main(){vec3 c=texture2D(t,u).rgb*g;
      if(gf>0.){float b=smoothstep(lo-.012,lo+.012,u.y)*(1.-smoothstep(hi-.012,hi+.012,u.y));c+=max(texture2D(tF,u).rgb-texture2D(tE,u).rgb,0.)*gf*b;}
      vec2 q=(u-.5)*vec2(1.5,1.);c*=1.-vig*dot(q,q)*.75;c*=dark;
      if(iso>0.){vec2 p=gl_FragCoord.xy+seed*71.;float i=iso/100.;vec3 n=vec3(ga(p),ga(p+91.),ga(p+213.));c+=n*(sqrt(max(c,0.)*i)*.0105+i*.00042);}
      c=max(c,0.);c=mix(c,.62+.38*(1.-exp(-(c-.62)/.38)),step(.62,c));c=min(c*1.012,1.);
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);gl_FragColor=vec4(max(c,0.),1.);}`,
    { t: { value: null }, tF: { value: null }, tE: { value: null }, g: { value: 1 }, gf: { value: 0 }, iso: { value: 0 }, vig: { value: .3 }, seed: { value: 0 }, lo: { value: 0 }, hi: { value: 1 }, dark: { value: 1 } });
  const blitM = raw('varying vec2 u;uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;gl_FragColor=vec4(mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);}', { t: { value: null } });
  const dofS = q(dofM), addS = q(addM), devS = q(devM), blitS = q(blitM);
  const flash = new THREE.PointLight('#fff6ea', 0, 26, 1.7); flash.position.set(-1.6, 3.4, 15.6); scene.add(flash);

  function aim() {
    cam.position.set(0, 1.62, 14.72); cam.rotation.order = 'YXZ'; cam.rotation.set(P.pitch, Math.PI + P.yaw, 0);
    cam.fov = 2 * Math.atan(12 / S.f) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  function pass(s, rt) { renderer.setRenderTarget(rt); renderer.render(s, OC); }
  function shot(b, N, cnt, dst = b.d) {                     // 一次場景＋景深
    renderer.setRenderTarget(b.s); renderer.clear(); renderer.render(scene, cam);
    const u = dofM.uniforms; u.tC.value = b.s.texture; u.tD.value = b.s.depthTexture; u.f.value = S.f; u.N.value = N; u.s.value = Math.max(.5, S.dist); u.H.value = b.h; u.cnt.value = cnt; pass(dofS, dst);
  }
  function develop(src, o, { g, iso = 0, dark = 1, vig = .3, gf = 0, F, E, lo = 0, hi = 1 }) {
    const u = devM.uniforms; u.t.value = src; u.g.value = g; u.iso.value = iso; u.dark.value = dark; u.vig.value = vig; u.gf.value = gf; u.tF.value = F || src; u.tE.value = E || src; u.lo.value = lo; u.hi.value = hi; u.seed.value = Math.random() * 40; pass(devS, o);
  }
  const vigOf = N => clamp(1.1 - Math.log2(N / 1.4) * .3, .15, 1.1);
  const guard = fn => { const a = renderer.autoClear, sm = renderer.shadowMap.autoUpdate, lc = renderer.localClippingEnabled; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; const fi = app.fill.intensity; app.fill.intensity = 0; const h = app.hideForPhoto || []; h.forEach(o => { o.userData.pv = o.visible; o.visible = false; }); try { fn(); } finally { app.fill.intensity = fi; h.forEach(o => { o.visible = o.userData.pv; }); renderer.setRenderTarget(null); renderer.autoClear = a; renderer.shadowMap.autoUpdate = sm; renderer.localClippingEnabled = lc; } };

  // 供各螢幕使用的即時影像（模擬目前曝光設定）
  P.renderLive = () => guard(() => { aim(); shot(live, S.N, 26); develop(live.d.texture, live.o, { g: BASE[S.light] * 2 ** clamp(evDiff(), -9, 9), iso: S.ISO, vig: vigOf(S.N) }); });
  P.data = new Uint8Array(LW * LH * 4); P.dw = LW; P.dh = LH; P.stamp = 0;
  P.read = () => { renderer.readRenderTargetPixels(live.o, 0, 0, LW, LH, P.data); P.stamp++; };

  let big = null;
  const ensure = () => { if (!big) { const w = app.lite ? 960 : 1500, h = w / 1.5; big = { s: withDepth(w, h), d: mk(w, h), a: mk(w, h), f: mk(w, h), o: out8(w, h), w, h }; } return big; };
  // 觀景窗：眼睛看到的真實光線，以最大光圈成像；按住景深預覽才縮光圈、變暗
  P.renderFinder = (preview, view) => { const b = ensure(); guard(() => { aim(); const N = preview ? S.N : 1.8; shot(b, N, app.lite ? 26 : 44); const ad = { day: 1, dusk: .92, night: .6 }[S.light]; develop(b.d.texture, b.o, { g: BASE[S.light] * ad, dark: preview ? clamp((2.8 / S.N) ** 1.15, .06, 1) : 1, vig: .5 }); }); P.blit(view); };
  P.blit = view => { blitM.uniforms.t.value = big.o.texture; const a = renderer.autoClear; renderer.setRenderTarget(null); renderer.setViewport(view.x, view.y, view.w, view.h); renderer.autoClear = false; renderer.render(blitS, OC); renderer.autoClear = a; };

  const pr = V(), seen = (x, y, z, m = 1.02) => { pr.set(x, y, z).project(cam); return Math.abs(pr.x) < m && Math.abs(pr.y) < m && pr.z < 1 && pr.z > -1; };
  P.capture = (step, W) => {
    const b = ensure(), T = S.T; aim(); let tram = false;
    const n = T <= 1 / 500 ? 1 : Math.round(clamp(4 + T * 70, 5, app.lite ? 20 : 34)), dt = T / n;
    guard(() => {
      renderer.setRenderTarget(b.a); renderer.setClearColor(0, 1); renderer.clear();
      for (let i = 0; i < n; i++) { if (i) step(dt); shot(b, S.N, n > 12 ? 40 : 110); addM.uniforms.t.value = b.d.texture; addM.uniforms.k.value = 1 / n; pass(addS, b.a); const x = W.tram.position.x; for (let k = -8; k <= 8; k += 2) tram = tram || seen(x + k, 1.8, 36); }
      let fl = {}; if (S.flash) { flash.intensity = 62; const keep = b.d; shot(b, S.N, 60, b.f); flash.intensity = 0; const op = Math.min(1, T * 250); fl = { gf: BASE.day * (S.ISO / 100) * (5.6 / S.N) ** 2, F: b.f.texture, E: keep.texture, lo: op >= 1 ? -1 : .5 - op / 2, hi: op >= 1 ? 2 : .5 + op / 2 }; }
      develop(b.a.texture, b.o, { g: BASE[S.light] * 2 ** clamp(evDiff(), -10, 10), iso: S.ISO, vig: vigOf(S.N), ...fl });
    });
    const px = new Uint8Array(b.w * b.h * 4); renderer.readRenderTargetPixels(b.o, 0, 0, b.w, b.h, px);
    const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; const g = c.getContext('2d'), im = g.createImageData(b.w, b.h), row = b.w * 4;
    for (let y = 0; y < b.h; y++) im.data.set(px.subarray((b.h - 1 - y) * row, (b.h - y) * row), y * row); g.putImageData(im, 0, 0);
    P.last = { canvas: c, N: S.N, T, ISO: S.ISO, f: Math.round(S.f), dist: S.dist, ev: evDiff(), light: S.light, flash: S.flash, tram, fountain: seen(-8.5, 1.6, 26, .95), model: seen(0, 1.5, 20.5) };
    return P.last;
  };
  const rc = new THREE.Raycaster();
  P.focusAt = (x, y) => { aim(); rc.setFromCamera({ x, y }, cam); rc.far = 400; const h = rc.intersectObjects(scene.children, true).find(i => i.object.visible && !i.object.isSprite && !i.object.isPoints && !(app.hideForPhoto || []).includes(i.object) && i.distance > .4); const d = V(); cam.getWorldDirection(d); return h ? h.distance * d.dot(rc.ray.direction) : 200; };
  P.aim = aim; P.seen = seen;
  return P;
}
