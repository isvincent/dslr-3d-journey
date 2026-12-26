// 進入點：場景組裝、鏡頭飛行、快門流程、拖曳與點選、主迴圈
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/addons/OrbitControls.js';
import { S, V, app, autoExp, clamp, lerp, smooth, seg, makeTextures, FONT, NUM } from './kit.js';
import { buildWorld } from './world.js';
import { buildDSLR, SCALE, AXIS_Y } from './dslr.js';
import { buildPhoto } from './photo.js';
import { buildScreens, SC, c2Start } from './screens.js';
import { buildStations } from './stations.js';
import { buildExtras } from './extras.js';
import { buildPeople } from './people.js';
import { CHAPTERS } from './content.js';
import { startAudio } from './audio.js';
import { initUI } from './ui.js';

const gsap = app.gsap = window.gsap, $ = s => document.querySelector(s);
const url = new URLSearchParams(location.search), reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
app.lite = url.has('lite') || ((matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1) && Math.min(screen.width, screen.height) < 900);
const say = t => { $('#loadT').textContent = t; return new Promise(r => setTimeout(r, 30)); };
// 載入畫面的光圈
const ap = $('#aperture'); const drawAp = o => { let h = ''; for (let i = 0; i < 9; i++) h += `<g transform="rotate(${i * 40 + o * 50})"><path d="M${lerp(2, 62, o)} -46Q${lerp(60, 96, o)} -40 100 30L${lerp(12, 66, o)} 64Q${lerp(-2, 58, o)} 10 ${lerp(2, 62, o)} -46" fill="${i % 2 ? '#565d62' : '#626a6f'}"/></g>`; ap.innerHTML = `<svg viewBox="-104 -104 208 208"><clipPath id="c"><circle r="100"/></clipPath><circle r="100" fill="#9fc4d4"/><g clip-path="url(#c)">${h}</g><circle r="101" fill="none" stroke="#16191a" stroke-width="5"/></svg>`; };
const load = { o: .04 }; drawAp(load.o); const prog = v => gsap.to(load, { o: v, duration: .5, onUpdate: () => drawAp(load.o) });

let renderer; const cv = $('#gl');
async function boot() {
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !app.lite || devicePixelRatio < 2, powerPreference: 'high-performance' }); } catch { await say('這個瀏覽器無法啟用 WebGL 2。請更新瀏覽器，或在設定中開啟硬體加速後重新整理。'); return; }
  let pr = Math.min(devicePixelRatio, app.lite ? 1.5 : 2); renderer.setPixelRatio(pr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.localClippingEnabled = true; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = app.camera = new THREE.PerspectiveCamera(42, 1, .15, 900); camera.position.set(25, 12, 31);
  const ctl = new OrbitControls(camera, cv); ctl.enableDamping = true; ctl.dampingFactor = .07; ctl.minDistance = 1.6; ctl.maxDistance = 95; ctl.maxPolarAngle = 1.545; ctl.target.set(0, 5, 3); ctl.zoomSpeed = .9; ctl.rotateSpeed = .75; ctl.autoRotateSpeed = .22;
  try { await Promise.race([Promise.all([`700 40px ${FONT}`, `600 40px ${NUM}`, '40px DSEG7'].map(f => document.fonts.load(f, '光圈快門相機0123'))), new Promise(r => setTimeout(r, 4000))]); } catch { /* 改用系統字型 */ }
  makeTextures(); prog(.2); await say('正在搭建老街與園區');
  const W = app.W = buildWorld(scene, renderer), photo = app.photo = buildPhoto(renderer, scene); buildScreens(photo); prog(.4); await say('正在組裝鏡頭、反光鏡與快門');
  const cam3 = app.dslr = buildDSLR(photo.tex); scene.add(cam3.root); prog(.55); await say('正在布置展館與儀表');
  const st = app.st = buildStations(scene, W, photo), ex = app.ex = buildExtras(scene); prog(.7); await say('正在請工作人員就位');
  const ppl = app.ppl = buildPeople(scene); W.setLight('day'); prog(.8); await say('正在啟動物理引擎');
  try { const R = (await import('../vendor/rapier/rapier.es.js')).default; await R.init(); st.initPhoton(R); st.initProps(R); } catch (e) { console.warn('物理引擎未載入，拖曳與光子模擬停用', e); }
  app.hideForPhoto.push(...cam3.hide); cam3.lcdM.map = photo.tex; cam3.lcdM.color.set('#fff');
  app.near = (x, z, d) => Math.hypot(camera.position.x - x, camera.position.z - z) < d;

  /* ---------- 一次拍攝的流程：由 S.seq（0→1）決定每個零件的位置 ---------- */
  let seqOn = false, prev = 0; const ev = [[.02, 'focus'], [.11, 'beep'], [.2, 'mirrorUp'], [.34, 'curtain'], [0, 'curtain'], [.69, 'mirrorDown']];
  function applySeq() {
    const p = S.seq, cs = c2Start(), re = smooth(.72, .79, p); S.mirror = smooth(.2, .32, p) - smooth(.68, .79, p); const k = smooth(.2, .33, p) - smooth(.69, .79, p);
    S.iris = 1.4 * (S.N / 1.4) ** k; S.focusErr = p > 0 ? .7 * (1 - smooth(.02, .11, p)) : 0; S.c1 = seg(.34, .46, p) * (1 - re); S.c2 = seg(cs, cs + .12, p) * (1 - re); S.sensor = smooth(.34, .44, p) * (1 - smooth(.8, .92, p)); S.write = p > .9 && p < 1 ? 1 : 0;
    if (p > prev && p - prev < .2) for (const e of ev) { const q = e[0] || cs; if (prev < q && p >= q) app.sfx(e[1]); } prev = p;
  }
  app.setSeq = p => { gsap.killTweensOf(S, 'seq,mirror,c1,c2,sensor,iris,focusErr'); seqOn = true; S.seq = p; };
  app.playSeq = (a = 0, b = 1, d = 9, done) => { app.setSeq(a); prev = a; S.seqPlay = true; gsap.to(S, { seq: b, duration: d, ease: 'none', onComplete: () => { S.seqPlay = false; done && done(); } }); };
  app.pose = (o, d = 1) => { seqOn = false; S.write = 0; gsap.killTweensOf(S, 'seq,mirror,c1,c2,sensor,iris,focusErr'); S.seq = 0; prev = 0; gsap.to(S, { ...o, duration: d, ease: 'power2.inOut' }); };
  app.setView = v => { S.view = v; gsap.to(S, { cut: v === 'cut' ? 1 : 0, xray: v === 'xray' ? 1 : 0, explode: v === 'explode' ? 1 : 0, duration: 1.3, ease: 'power2.inOut', overwrite: 'auto' }); };
  app.setRays = r => { S.rayMode = r; S.rays.vf = +/vf|all/.test(r); S.rays.af = +/af|all/.test(r); S.rays.sensor = +/sensor|all/.test(r); };
  app.setIris = n => { if (!seqOn) gsap.to(S, { iris: n, duration: .5 }); };
  app.expose = on => { app.exposed = on; app.pose(on ? { mirror: 1, c1: 1, c2: 0, sensor: 1, iris: S.N, focusErr: 0 } : { mirror: 0, c1: 0, c2: 0, sensor: 0, iris: 1.4, focusErr: 0 }); };

  /* ---------- 鏡頭 ---------- */
  let off = { x: 0, y: 0 }, W0 = 1, H0 = 1; const body = document.body;
  function layout() {
    W0 = innerWidth; H0 = innerHeight; renderer.setSize(W0, H0, false); camera.aspect = W0 / H0; camera.fov = W0 / H0 < .8 ? 54 : 42; camera.updateProjectionMatrix(); app.shootLayout && app.shootLayout();
  }
  const wantOff = () => { const s = $('#sheet'), open = !body.classList.contains('sheet-off') && !body.classList.contains('no-sheet'); if (!open) return [0, W0 < 761 ? .04 : .03]; const r = s.getBoundingClientRect(); return W0 < 761 && H0 > 520 ? [0, Math.min(.27, r.height / H0 / 2)] : [r.width / W0 / 2, .05]; };
  addEventListener('resize', layout); layout();
  app.fly = (p, t, d = 2.4) => {
    gsap.killTweensOf([camera.position, ctl.target]); const tt = V(...t), pp = V(...p); const open = !body.classList.contains('sheet-off') && !body.classList.contains('no-sheet'), sw = open ? $('#sheet').getBoundingClientRect() : null, low = W0 < 761 && H0 > 520, free = low ? W0 / (H0 * (open ? .5 : .78)) : (W0 - (sw ? sw.width + 30 : 0)) / H0, k = clamp(1.26 / free * (low ? .82 : 1), 1, 1.9); pp.sub(tt).multiplyScalar(k).add(tt); pp.y = Math.max(pp.y, .5); ctl.enabled = false; clearTimeout(app.ft);
    if (reduce) d = .01; const mid = pp.clone().lerp(camera.position, .5), far = camera.position.distanceTo(pp) > 26; gsap.to(ctl.target, { x: tt.x, y: tt.y, z: tt.z, duration: d, ease: 'power2.inOut' });
    // 長距離移動時沿弧線飛越，避免穿過相機模型
    const a = camera.position.clone(), lift = far ? Math.max(0, 17 - Math.max(mid.y, 0)) : 0, u = { v: 0 }; gsap.killTweensOf(app.flyU || {}); app.flyU = u; gsap.to(u, { v: 1, duration: d, ease: 'power2.inOut', onUpdate: () => { camera.position.lerpVectors(a, pp, u.v); camera.position.y += Math.sin(u.v * Math.PI) * lift; const r = Math.hypot(camera.position.x, camera.position.z - 3); if (far && r < 9 && camera.position.y < 12) camera.position.y = 12; }, onComplete: () => { ctl.enabled = true; } });
    app.ft = setTimeout(() => { ctl.enabled = true; }, d * 1000 + 300);
  };
  app.home = () => { W0 / H0 < .8 ? app.fly([31, 21, 17], [0, 3.5, 3]) : app.fly([27, 14, 35], [0, 4.6, 5]); };
  const stopFly = () => { if (app.flyU) gsap.killTweensOf(app.flyU); gsap.killTweensOf(ctl.target); ctl.enabled = true; };

  /* ---------- 導覽段落 → 場景狀態 ---------- */
  app.applyBeat = (c, i) => {
    const d = { view: 'outside', rays: 'none', seq: 'reset', focusErr: 0 }, cur = c.beats[i].do || {}; for (let k = 0; k <= i; k++) { const b = c.beats[k].do || {}; for (const q of ['view', 'rays', 'seq', 'iris']) if (b[q] !== undefined) d[q] = b[q]; }
    app.irisFollow = c.id === 'iris'; for (const k of ['N', 'T', 'ISO']) if (cur[k] !== undefined) S[k] = cur[k]; S.amode = cur.amode || (cur.T !== undefined ? 'M' : cur.N !== undefined ? 'Av' : S.amode); if (cur.N !== undefined || cur.amode) S.ec = cur.ec || 0; if (cur.fmt) S.fmt = cur.fmt; if (cur.stab !== undefined) S.stab = cur.stab; if (cur.f) gsap.to(S, { f: cur.f, duration: 1.6, ease: 'power2.inOut' }); if (cur.light && cur.light !== S.light) app.setLight(cur.light); autoExp();
    app.setView(d.view); S.only = cur.only || null; app.setRays(d.rays); gsap.killTweensOf(S, 'mirror');
    if (cur.seqTo) app.playSeq(...cur.seqTo); else { app.expose(d.seq === 'expose'); if (d.iris && !app.exposed) app.pose({ mirror: 0, c1: 0, c2: 0, sensor: 0, focusErr: 0, iris: S.N }); }
    if (typeof cur.focusErr === 'number') app.pose({ mirror: 0, c1: 0, c2: 0, sensor: 0, iris: 1.4, focusErr: cur.focusErr }, 1.4);
    if (cur.focusErr === 'solve') { app.pose({ mirror: 0, c1: 0, c2: 0, sensor: 0, iris: 1.4, focusErr: .9 }, .6); gsap.to(S, { focusErr: 0, duration: 1.2, delay: 3, ease: 'power3.inOut', onStart: () => app.sfx('focus'), onComplete: () => app.sfx('beep') }); }
    if (cur.mirror === 'cycle') app.cycleMirror(3);
    if (cur.bench) st.bench.go(cur.bench); if (cur.demo) { st.demo.T = cur.demo; st.demo.ph = 0; } if (cur.photon) cur.photon === 'read' ? st.photon.readout() : st.photon.start(cur.photon === 'bright');
    app.showParts(c.beats[i].parts || []); app.fly(...c.beats[i].cam); app.ui && app.ui.refresh();
  };
  app.cycleMirror = (n = 1) => { const tl = gsap.timeline({ delay: n > 1 ? 1.4 : 0 }); for (let i = 0; i < n; i++) tl.call(() => app.sfx('mirrorUp')).to(S, { mirror: 1, duration: .28, ease: 'power3.in' }).set(S, { c1: 1, sensor: 1 }).to({}, { duration: 1.1 }).set(S, { c1: 0, sensor: 0 }).call(() => app.sfx('mirrorDown')).to(S, { mirror: 0, duration: .3, ease: 'power2.in' }).to({}, { duration: 1.6 }); return tl; };
  app.setLight = k => { W.setLight(k); st.soft.emissiveIntensity = { day: .5, dusk: .9, night: 1.1 }[k]; $('#lightT').textContent = { day: '白天', dusk: '黃昏', night: '夜晚' }[k]; autoExp(); liveAt = 0; };

  /* ---------- 標籤 ---------- */
  const LB = $('#labels'), pins = [], plabs = []; const mkL = (t, cls, fn) => { const e = document.createElement('div'); e.className = 'lb ' + cls; const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = fn; e.append(b); LB.append(e); return e; };
  CHAPTERS.forEach((c, i) => { if (c.pin) pins.push({ e: mkL(c.title, 'pin', () => app.ui.open(i)), p: V(...c.pin), i, far: ['intro', 'bench', 'shutter', 'shake', 'sensor', 'format', 'engine', 'exposure', 'history', 'shoot'].includes(c.id) }); });
  app.showParts = names => { plabs.splice(0).forEach(l => l.e.remove()); for (const n of names) { const p = cam3.parts[n]; if (p) plabs.push({ e: mkL(p.label.replace(/（.*/, ''), 'part', () => app.onPart(n, p)), part: p, n, p: V() }); } };
  app.onPart = (k, p) => app.ui.part(k, p);
  const v = V(), v2 = V(); let ppx = 0;
  function labels() {
    const w = W0, h = H0, dist = camera.position.distanceTo(v2.set(0, 5, 3)), show = app.pins && dist > 15; const used = [];
    const put = (l, vis) => { v.copy(l.p).project(camera); const x = (v.x * .5 + .5) * w, y = (-v.y * .5 + .5) * h; const on = vis && v.z < 1 && x > 30 && x < w - 30 && y > 60 && y < h - 40; if (!on) { if (l.v !== 0) { l.e.style.display = 'none'; l.v = 0; } return; } if (l.v !== 1) { l.e.style.display = ''; l.v = 1; l.w = l.e.firstChild.offsetWidth; } let dy = 0; for (let t = 0; t < 6; t++) { const c = used.find(u => Math.abs(u[0] - x) < (u[2] + l.w) / 2 + 4 && Math.abs(u[1] - (y - dy)) < 34); if (!c) break; dy = y - c[1] + 35; } used.push([x, y - dy, l.w]); l.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; l.e.firstChild.style.transform = `translate(-50%,${(-dy).toFixed(0)}px)`; l.e.style.setProperty('--dy', dy.toFixed(0) + 'px'); };
    for (const l of plabs) { l.p.copy(l.part.anchor).addScaledVector(l.part.ex, S.explode); cam3.root.localToWorld(l.p); } plabs.sort((a, b) => a.p.y - b.p.y); for (const l of plabs) put(l, true); for (const l of pins) put(l, app.pins && (l.far ? show : dist > 11 && dist < 25));
  }

  /* ---------- 點選與拖曳 ---------- */
  const rc = new THREE.Raycaster(), nd = new THREE.Vector2(), tip = $('#tip'); let down = null, drag = null, touches = 0;
  const ray = e => { nd.set(e.clientX / W0 * 2 - 1, 1 - e.clientY / H0 * 2); rc.setFromCamera(nd, camera); };
  const ok = h => { const m = h.object.material, c = m && m.clippingPlanes && m.clippingPlanes[0]; if (h.object.isSprite || !h.object.visible) return false; if (c) { if (S.xray > .5) return false; if (c.distanceToPoint(h.point) < 0) return false; } return true; };
  const findHot = () => { const h = rc.intersectObjects(app.hot, true).find(ok); if (!h) return null; let o = h.object; while (o && !o.userData.hot) o = o.parent; return o && { o, ...o.userData.hot }; };
  const findDrag = () => { const h = rc.intersectObjects(app.drag.map(d => d.obj), true)[0]; if (!h) return null; let o = h.object; while (o) { const d = app.drag.find(a => a.obj === o); if (d) return { d, p: h.point }; o = o.parent; } };
  cv.addEventListener('pointerdown', e => { touches++; stopFly(); tip.hidden = true; if (touches > 1) { if (drag) { drag.d.end && drag.d.end(); drag = null; } down = null; return; } down = { x: e.clientX, y: e.clientY, t: performance.now() }; ray(e); const f = findDrag(); if (f) { ctl.enabled = false; f.d.start && f.d.start(); const pl = f.d.plane(), q = V(); drag = { d: f.d, pl, off: rc.ray.intersectPlane(pl, q) ? q.clone().sub(f.d.obj.getWorldPosition(V())) : V() }; if (f.d.obj.parent !== scene) drag.off.set(0, 0, 0); try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } e.stopImmediatePropagation(); } }, true);
  let hv = 0; cv.addEventListener('pointermove', e => {
    if (drag) { ray(e); const q = V(); if (rc.ray.intersectPlane(drag.pl, q)) drag.d.move(q.sub(drag.off)); tip.hidden = true; return; }
    if (e.pointerType !== 'mouse' || e.buttons || performance.now() - hv < 70) return; hv = performance.now(); ray(e); const h = findHot(); cv.classList.toggle('hot', !!h); tip.hidden = !h; if (h) { tip.textContent = h.name; tip.style.left = Math.min(e.clientX, W0 - 260) + 'px'; tip.style.top = e.clientY + 'px'; }
  });
  const up = e => { touches = Math.max(0, touches - 1); const was = drag; if (drag) { drag.d.end && drag.d.end(); drag = null; ctl.enabled = true; } if (down && e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 600) { ray(e); const h = findHot(); if (h && h.fn) h.fn(); else if (!was && innerWidth < 761) document.querySelector('#rail').classList.remove('open'); } down = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { tip.hidden = true; });

  /* ---------- 主迴圈 ---------- */
  app.step = dt => { app.time += dt; const t = app.time; W.update(t); ppl.update(t, dt); st.update(t, dt); ex.update(t); if (seqOn) applySeq(); cam3.update(t); };
  let last = performance.now(), fr = 0, liveAt = 0, scrAt = 0, si = 0, acc = 0, cnt = 0; const order = ['live', 'hist', 'timing', 'gauge', 'af', 'meter', 'status', 'shutter', 'photon', 'factory', 'shake', 'format'];
  app.shadowDirty = 2; let warm = last + 7000, good = 0, bad = 0, calm = 0, cap = 9; const maxPr = () => Math.min(devicePixelRatio, app.lite ? 1.5 : 2);
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last, dt = Math.min(.05, raw / 1000); last = now; if (document.hidden) return; fr++; renderer.info.reset();
    if (!app.freeze) app.step(dt);
    if (app.shoot) { app.shoot(now, dt); return; }
    ctl.autoRotate = !!(app.ui && app.ui.playing) && !reduce && !drag && ctl.enabled && !down; ctl.update(dt); if (camera.position.y < .4) camera.position.y = .4;
    const [ox, oy] = wantOff(); off.x = lerp(off.x, ox, .1); off.y = lerp(off.y, oy, .1); camera.setViewOffset(W0, H0, off.x * W0, off.y * H0, W0, H0);
    if (fr % (app.lite ? 5 : 2) === 0 || app.shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; app.shadowDirty--; }
    camera.updateMatrixWorld(); v2.copy(camera.position).sub(ctl.target); const vd = v2.length(); app.fill.position.copy(ctl.target).addScaledVector(v2, Math.min(.55, 9 / vd)); app.fill.position.y = Math.max(app.fill.position.y + 1.6, 3); app.fill.intensity = app.fillI * clamp(vd / 14, .5, 2.4); renderer.render(scene, camera);
    if (now - liveAt > (app.lite ? 900 : 330)) { liveAt = now; photo.renderLive(); photo.read(); app.calcHist(); if (photo.stamp === 2 && !photo.last) st.setPhoto(app.liveCanvas()); }
    if (now - scrAt > 60) { scrAt = now; if (S.seqPlay) SC.timing.redraw(); else SC[order[si++ % order.length]].redraw(); app.ui && app.ui.mirror(); }
    labels();
    // 依實際幀率調整解析度：不順時下降，順暢時恢復。載入與切換分頁的短暫卡頓不列入計算
    if (raw > 400) warm = now + 2500; if (now < warm) { acc = cnt = 0; return; } acc += raw; cnt++;
    if (cnt >= 60) { const m = acc / cnt, p0 = pr; acc = cnt = 0; if (app.autoQ === false) return; if (m > 36) { good = 0; if (++bad >= 2) { bad = 0; cap = Math.max(.75, pr * .88); pr = Math.max(.75, pr * .82); } } else { bad = 0; if (m < 21) { if (++calm > 9) { calm = 0; cap = 9; } if (++good >= 3) { good = 0; pr = Math.min(maxPr(), cap, pr * 1.18); } } else good = 0; } if (pr !== p0) { renderer.setPixelRatio(pr); layout(); } }
  }
  app.setQ = q => { app.autoQ = q === 'auto'; pr = q === 'high' ? Math.min(devicePixelRatio, 2) : q === 'low' ? .8 : Math.min(devicePixelRatio, app.lite ? 1.5 : 2); renderer.setPixelRatio(pr); layout(); };
  app.renderer = renderer; app.scene = scene; app.ctl = ctl; app.info = () => renderer.info.render;
  initUI(cv); prog(.95); await say('正在編譯光影'); order.forEach(k => SC[k].redraw()); app.step(.016); renderer.shadowMap.needsUpdate = true; renderer.compile(scene, camera); requestAnimationFrame(frame); app.home();
  await say('光穿過鏡片、避開鏡子、通過簾幕的縫隙，最後成為一張照片。戴上耳機，走進這臺相機。'); $('#start').hidden = false; document.body.classList.remove('loading'); app.ready = true;
  const go = auto => { startAudio(); gsap.to(load, { o: 1, duration: .9, ease: 'power2.inOut', onUpdate: () => drawAp(load.o) }); $('#load').classList.add('gone'); auto ? app.ui.mode('auto') : app.ui.mode('manual'); }; const dl = /^#([a-z]+)(?:-(\d+))?$/.exec(location.hash), di = dl ? CHAPTERS.findIndex(c => c.id === dl[1]) : -1; if (di >= 0) $('#goFree').textContent = '前往：' + CHAPTERS[di].title;
  $('#goAuto').onclick = () => go(true); $('#goFree').onclick = () => { go(false); if (di >= 0) app.ui.go(di, clamp((+dl[2] || 1) - 1, 0, CHAPTERS[di].beats.length - 1)); }; $('#goAuto').focus({ preventScroll: true });
}
boot().catch(e => { console.error(e); $('#loadT').textContent = '載入失敗：' + e.message + '。請重新整理頁面；若直接開啟檔案，請改用本機伺服器（見 README）。'; });
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !url.has('nosw')) addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && app.toast) app.toast('網站內容已更新，重新整理就能看到新版。'); }); navigator.serviceWorker.register('sw.js').catch(() => {}); });
