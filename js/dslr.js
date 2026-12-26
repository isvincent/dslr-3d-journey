// 巨型數位單眼相機「OBSCURA D-1」
// 內部座標以公分為單位：感光元件在 z=0，鏡頭朝 +z，法蘭距 44 mm，全片幅 36×24 mm
import * as THREE from 'three';
import { S, T, V, app, mat, tex, box, cyl, sph, mesh, hot, lerp, clamp, FONT, NUM, LCD, evDiff, tLabel } from './kit.js';

export const SCALE = .75, AXIS_Y = 4.8;
export const clipPlane = new THREE.Plane(V(-1, 0, 0), 12);
const CUT = '#c9402c';

/* 外殼材質：剖開時，看到背面就塗上剖面紅，模擬博物館剖面模型的切口 */
const shellMats = [];
function shell(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: .15, side: THREE.DoubleSide, clippingPlanes: [clipPlane], clipShadows: true, ...o });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      `#include <opaque_fragment>
       if(!gl_FrontFacing && opacity>.95) gl_FragColor = vec4(vec3(.58,.085,.045)*(.75+.25*max(0.,normal.y)),1.);`);
  };
  shellMats.push(m); return m;
}

function lensGeo(r, s1, s2, t) {
  const p = [], n = 12;
  for (let i = 0; i <= n; i++) { const q = i / n; p.push(new THREE.Vector2(q * r + 1e-4, -(t / 2 + s2 * (1 - q * q)))); }
  for (let i = n; i >= 0; i--) { const q = i / n; p.push(new THREE.Vector2(q * r + 1e-4, t / 2 + s1 * (1 - q * q))); }
  return new THREE.LatheGeometry(p, 48).rotateX(Math.PI / 2);
}
const ringGeo = (r0, r1, z0, z1, n = 72, ch = .08) => new THREE.LatheGeometry([
  [r0, z0], [r1 - ch, z0], [r1, z0 + ch], [r1, z1 - ch], [r1 - ch, z1], [r0, z1], [r0, z0]].map(a => new THREE.Vector2(...a)), n).rotateX(Math.PI / 2);

/* 縱走式焦平面快門：前簾、後簾各四片葉片。c1/c2＝0→1 為由上往下走完行程 */
export function makeShutter(w, h, { frame = true, n = 4, th = .02, cA = '#3b3f44', cB = '#6b4a2c', cF = '#1d1f21', me = .65 } = {}) {
  const g = new THREE.Group(), A = [], B = [];
  const m1 = mat(cA, { metalness: me, roughness: .4 }), m2 = mat(cB, { metalness: me, roughness: .42 });
  const bh = h / n * 1.14;
  for (let k = 0; k < n; k++) {
    A.push(mesh(box(w * 1.06, bh, th), m1, [0, 0, th * (k + 1) * 1.2], null, g));
    B.push(mesh(box(w * 1.06, bh, th), m2, [0, 0, -th * (k + 1) * 1.2], null, g));
  }
  if (frame) {
    const fm = mat(cF, { metalness: .4, roughness: .5 }), H = h * 1.95, W = w * 1.24, d = th * 14, s = (W - w) / 2;
    for (const x of [-1, 1]) mesh(box(s, H, d), fm, [x * (w + s) / 2, 0, 0], null, g);
    for (const y of [-1, 1]) for (const z of [-1, 1]) mesh(box(W, h * .475, th), fm, [0, y * h * .7375, z * d / 2], null, g);
    const arm = mat('#b9bcbd', { metalness: .85, roughness: .3 });
    g.userData.arms = [];
    for (const [y, L] of [[.3, A], [-.3, A], [.3, B], [-.3, B]]) {
      const p = new THREE.Group(); p.position.set(w * .57, y * h, d / 2 + th * 1.4 + (L === B ? th * 1.4 : 0)); g.add(p);
      mesh(box(w * .3, h * .045, th), arm, [-w * .15, 0, 0], null, p); mesh(cyl(h * .035, h * .035, th * 3, 12), arm, [0, 0, 0], [Math.PI / 2, 0, 0], p);
      g.userData.arms.push([p, L === B]);
    }
  }
  const set = (c1, c2) => {
    for (let k = 0; k < n; k++) {
      const closed = h / 2 - (k + .5) * h / n;
      A[k].position.y = lerp(closed, -h * .72 - k * h * .012, c1);
      B[k].position.y = lerp(h * .72 + (n - k) * h * .012, closed, c2);
    }
    (g.userData.arms || []).forEach(([p, b]) => { p.rotation.z = lerp(-.55, .55, b ? c2 : c1); });
  };
  set(0, 0);
  return { group: g, set };
}

export function buildDSLR(photoTex) {
  const root = new THREE.Group(); root.position.y = AXIS_Y; root.scale.setScalar(SCALE);
  const parts = {};
  const part = (name, label, ex = [0, 0, 0], anchor = [0, 0, 0]) => {
    const g = new THREE.Group(); root.add(g);
    parts[name] = { g, label, ex: V(...ex), anchor: V(...anchor) };
    return g;
  };
  const body = shell('#25272a', { bumpMap: T.grain, bumpScale: .6 });
  const leather = shell('#1c1d1f', { bumpMap: T.leather, bumpScale: 3, roughness: .82, metalness: 0 });
  const trim = shell('#33363a', { metalness: .45, roughness: .42 });
  const barrel = shell('#232527', { metalness: .5, roughness: .42 });
  const rubber = shell('#18191a', { metalness: 0, roughness: .9 });
  const steel = shell('#b9bcbe', { metalness: .92, roughness: .25 });
  const red = shell('#b8231c', { metalness: .3, roughness: .35 });

  /* ---------- 機身外殼 ---------- */
  const outline = (k = 0) => {            // k：向內縮，做出殼的厚度
    const s = new THREE.Shape(), x0 = -7.5 + k, x1 = 6.6 - k, y0 = -5 + k, yt = 3.7 - k, r = .9;
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
    s.lineTo(x1, yt - 1.2); s.quadraticCurveTo(x1, yt, x1 - 1.4, yt); s.lineTo(3.5 - k, yt + .1);
    s.quadraticCurveTo(2.9 - k, yt + .3, 2.55 - k, yt + 1.5); s.quadraticCurveTo(2.2 - k, 6.5 - k, 1.2, 6.55 - k);
    s.lineTo(-1.2, 6.55 - k); s.quadraticCurveTo(-2.2 + k, 6.5 - k, -2.55 + k, yt + 1.5);
    s.quadraticCurveTo(-2.9 + k, yt + .3, -3.5 + k, yt + .1); s.lineTo(x0 + 1.1, yt); s.quadraticCurveTo(x0, yt, x0, yt - 1.1);
    s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  };
  const ext = (s, d, b = .25) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 14 });
  const hole = (s, r, x = 0, y = 0) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(p); return s; };

  const mid = part('shell', '鎂合金骨架', [0, 0, 0], [6.4, -2, .5]);
  const ringS = outline(); ringS.holes.push(new THREE.Path(outline(.38).getPoints(14).reverse()));
  mesh(ext(ringS, 5.2, 0), body, [0, 0, -2.05], null, mid);
  const front = part('front', '前面板', [0, 0, 6], [5.2, 1, 3.8]);
  mesh(ext(hole(outline(), 3.35), .25), body, [0, 0, 3.3], null, front);
  const back = part('back', '背板與液晶螢幕', [0, 0, -13], [4, -3, -2.6]);
  mesh(ext(outline(), .2, .2), body, [0, 0, -2.6], null, back);
  mesh(box(14.02, 7.2, .1, .04), leather, [-.45, -1.3, -2.55], null, back).visible = false;

  // 前面仿皮與握把
  const pad = new THREE.Shape(); pad.moveTo(6.25, -4.5); pad.lineTo(6.25, 2.6); pad.lineTo(3.9, 2.6); pad.absarc(0, 0, 4.35, .64, -.9, true); pad.lineTo(3, -4.5);
  mesh(ext(pad, .1, .05), leather, [0, 0, 3.72], null, front);
  const grip = new THREE.Shape();
  grip.moveTo(-7.65, -1.8); grip.lineTo(-7.75, 3.8); grip.bezierCurveTo(-7.8, 6.5, -5, 6.4, -4.75, 4.9); grip.quadraticCurveTo(-4.6, 3.9, -3.95, 3.5); grip.lineTo(-3.95, 3.2); grip.lineTo(-7, 3.1); grip.lineTo(-7.2, -1.8);
  const gg = ext(grip, 7.6, .2).rotateX(-Math.PI / 2).scale(1, 1, -1);          // xz 輪廓 → 沿 y 長出來
  { const i = gg.index; if (i) { for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 2)); i.setX(k + 2, a); } } else { for (const n of ['position', 'normal', 'uv']) { const a = gg.attributes[n], s = a.itemSize; for (let k = 0; k < a.count; k += 3) for (let c = 0; c < s; c++) { const t = a.array[k * s + c]; a.array[k * s + c] = a.array[(k + 2) * s + c]; a.array[(k + 2) * s + c] = t; } } } gg.computeVertexNormals(); }
  const gripG = part('grip', '握把（內藏電池）', [-5, 0, 3], [-7.6, -1, 5]);
  mesh(gg, leather, [0, -4.7, 0], null, gripG);
  mesh(box(3.2, .5, 2.7, .22), body, [-6.15, 3.05, 4.65], [.16, 0, 0], gripG);

  // 上方控制：快門鈕、主撥盤、模式轉盤、熱靴、肩部螢幕
  const top = part('controls', '上部操控區', [0, 7, 0], [-6.1, 3.7, 4.7]);
  const btn = mesh(cyl(.52, .56, .28, 32), steel, [-6.15, 3.46, 4.9], [.2, 0, 0], top);
  mesh(new THREE.TorusGeometry(.66, .09, 10, 36).rotateX(Math.PI / 2), trim, [-6.15, 3.36, 4.88], [.2, 0, 0], top);
  const dialA = mesh(cyl(.62, .62, .42, 40), rubber, [-6.1, 3.5, 3.1], [0, 0, 0], top);
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; mesh(box(.06, .4, .06), trim, [Math.cos(a) * .62, 0, Math.sin(a) * .62], [0, -a, 0], dialA); }
  const mode = new THREE.Group(); mode.position.set(5, 3.72, .4); top.add(mode);
  mesh(cyl(1.18, 1.22, .55, 48), trim, [0, .25, 0], null, mode);
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; mesh(box(.05, .5, .09), rubber, [Math.cos(a) * 1.21, .25, Math.sin(a) * 1.21], [0, -a, 0], mode); }
  const modeTex = tex(256, 256, g => {
    g.fillStyle = '#26282b'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.textAlign = 'center'; g.textBaseline = 'middle';
    ['M', 'Av', 'Tv', 'P', 'A+', 'C1', 'C2', 'B'].forEach((t, i) => { g.save(); g.rotate(i / 8 * 6.283); g.fillStyle = t === 'A+' ? '#7fc06a' : '#f0eee6'; g.font = `600 38px ${NUM}`; g.fillText(t, 0, -90); g.restore(); });
  });
  mesh(new THREE.CircleGeometry(1.12, 40).rotateX(-Math.PI / 2).rotateY(Math.PI), shell('#fff', { map: modeTex }), [0, .535, 0], null, mode);
  const shoe = shell('#8d9092', { metalness: .9, roughness: .3 });
  mesh(box(1.9, .1, 1.9), shoe, [0, 6.6, .6], null, top);
  for (const x of [-1, 1]) { mesh(box(.12, .34, 1.9), shoe, [x * .92, 6.74, .6], null, top); mesh(box(.34, .08, 1.9), shoe, [x * .8, 6.9, .6], null, top); }
  for (const [x, z] of [[0, .6], [.35, 0], [-.35, 0], [.2, -.3], [-.2, -.3]]) mesh(cyl(.09, .09, .06, 12), mat('#d6b25a', { metalness: .9, roughness: .3 }), [x, 6.67, z], null, top);

  const face = (w, h, m, up, n) => {     // 建立指定「上方」與「法線」的平面
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), u = V(...up), nn = V(...n), x = u.clone().cross(nn);
    p.setRotationFromMatrix(new THREE.Matrix4().makeBasis(x, u, nn)); return p;
  };
  const topC = document.createElement('canvas'); topC.width = 384; topC.height = 224;
  const topT = new THREE.CanvasTexture(topC); topT.colorSpace = THREE.SRGBColorSpace;
  const topM = shell('#fff', { map: topT, emissive: '#fff', emissiveMap: topT, emissiveIntensity: .35, roughness: .3 });
  mesh(box(4, .14, 2.5, .06), trim, [-4.05, 3.72, -.3], null, top);
  const topL = face(2.9, 1.69, topM, [0, 0, 1], [0, 1, 0]); topL.position.set(-5.1, 3.8, -.3); top.add(topL);

  // 背面：LCD、按鍵、轉盤
  const lcdM = new THREE.MeshBasicMaterial({ color: '#dfe5e6', clippingPlanes: [clipPlane], toneMapped: false });
  mesh(box(8.6, 5.8, .25, .1), trim, [1.3, -1.4, -2.72], null, back);
  const lcd = face(7.6, 5.07, lcdM, [0, 1, 0], [0, 0, -1]); lcd.position.set(1.3, -1.35, -2.86); back.add(lcd);
  const wheel = new THREE.Group(); wheel.position.set(-5.4, -1.6, -2.72); wheel.rotation.x = Math.PI / 2; back.add(wheel);
  mesh(new THREE.TorusGeometry(1.05, .24, 12, 44).rotateX(Math.PI / 2), rubber, null, null, wheel);
  mesh(cyl(.6, .6, .3, 32), trim, null, null, wheel);
  for (const [x, y] of [[-4.2, 2.4], [-5.4, 2.4], [-6.5, 2.5], [-4.3, 1], [-4.2, -3.8], [-5.5, -3.8], [5.9, 2.6], [4.8, 2.6]]) mesh(cyl(.3, .32, .22, 20), trim, [x, y, -2.72], [Math.PI / 2, 0, 0], back);
  mesh(cyl(.45, .45, .3, 24), shell('#c9c9c4'), [-4.1, 1, -2.74], [Math.PI / 2, 0, 0], back);

  // 機身銘牌
  const logo = (t, w, h, px = 90) => new THREE.MeshStandardMaterial({ transparent: true, roughness: .4, metalness: .2, clippingPlanes: [clipPlane], map: tex(Math.round(px * w / h), px, (g, W, H) => { g.fillStyle = '#f2f0ea'; g.font = `600 ${H * .82}px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '6px'; g.fillText(t, W / 2, H / 2 + 4); }) });
  const l1 = face(3.6, .82, logo('OBSCURA', 3.6, .82), [0, 1, 0], [0, 0, 1]); l1.position.set(0, 5.1, 3.83); front.add(l1);
  const l2 = face(1.7, .8, logo('D-1', 1.7, .8), [0, 1, 0], [0, 0, 1]); l2.position.set(5.35, 3.12, 3.83); front.add(l2);
  mesh(cyl(.55, .55, .35, 28), trim, [4.15, -1.9, 3.95], [Math.PI / 2, 0, 0], front);        // 鏡頭釋放鈕
  for (const x of [-1, 1]) mesh(new THREE.TorusGeometry(.34, .09, 8, 20), steel, [x * 7 - .4, 3.2, .4], [0, Math.PI / 2, 0], mid);

  // 接環
  const mount = part('mount', '鏡頭接環與電子接點', [0, 0, 6], [2.6, 2.6, 4.4]);
  mesh(ringGeo(2.75, 3.6, 3.75, 4.35), steel, null, null, mount);
  for (let i = 0; i < 8; i++) { const a = -1.57 + (i - 3.5) * .11; mesh(cyl(.07, .07, .1, 10), mat('#d6b25a', { metalness: .9, roughness: .25 }), [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 4.1], [Math.PI / 2, 0, 0], mount); }
  mesh(sph(.13), red, [0, 3.35, 4.38], null, mount);

  /* ---------- 鏡頭 ---------- */
  const lens = part('lens', '變焦鏡頭', [0, 0, 7], [0, 4.2, 10]);
  mesh(ringGeo(2.9, 3.75, 4.4, 5.5), steel, null, null, lens);
  mesh(ringGeo(3.55, 4.1, 5.4, 7.6), barrel, null, null, lens);
  const scaleT = tex(1024, 128, (g, w, h) => {
    g.fillStyle = '#232527'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.font = `600 44px ${NUM}`;
    [24, 35, 50, 70, 85, 105, 135, 200].forEach((f, i) => { g.fillStyle = '#f2f0ea'; const x = 90 + i * 118; g.fillText(f, x, 62); g.fillRect(x - 2, 78, 4, 30); });
    g.fillStyle = '#e2a72e'; g.fillText('mm', 1000, 62);
  }, { srgb: true });
  const zoomRing = new THREE.Group(); lens.add(zoomRing);
  mesh(ringGeo(3.6, 4.28, 7.7, 9.9), rubber, null, null, zoomRing);
  const ribs = new THREE.InstancedMesh(box(.12, .17, 1.9), rubber, 72), M = new THREE.Matrix4();
  for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; ribs.setMatrixAt(i, M.makeRotationZ(a).setPosition(Math.cos(a) * 4.3, Math.sin(a) * 4.3, 8.8)); }
  zoomRing.add(ribs);
  const band = mesh(new THREE.CylinderGeometry(4.115, 4.115, .8, 72, 1, true).rotateX(Math.PI / 2).rotateZ(-.6), shell('#fff', { map: scaleT }), [0, 0, 7.1], null, zoomRing); band.castShadow = false;
  mesh(ringGeo(3.55, 4.1, 9.95, 10.9), barrel, null, null, lens);
  const focusRing = new THREE.Group(); lens.add(focusRing);
  mesh(ringGeo(3.6, 4.22, 10.95, 12.4), rubber, null, null, focusRing);
  const rib2 = new THREE.InstancedMesh(box(.1, .1, 1.2), rubber, 96);
  for (let i = 0; i < 96; i++) { const a = i / 96 * 6.2832; rib2.setMatrixAt(i, M.makeRotationZ(a).setPosition(Math.cos(a) * 4.24, Math.sin(a) * 4.24, 11.68)); }
  focusRing.add(rib2);
  mesh(ringGeo(3.62, 4.12, 12.45, 12.65), red, null, null, lens);
  mesh(ringGeo(3.62, 4.16, 12.68, 15), barrel, null, null, lens);
  mesh(new THREE.LatheGeometry([[2.9, 14.35], [3.62, 14.9], [3.62, 14.2], [2.9, 14.2], [2.9, 14.35]].map(a => new THREE.Vector2(...a)), 64).rotateX(Math.PI / 2), rubber, null, null, lens).visible = false;
  const nameT = tex(2048, 64, (g, w, h) => { g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f0ea'; g.font = `600 44px ${NUM}`; g.fillText('OBSCURA ZOOM LENS  24-200mm  1:1.4  ASPHERICAL  ULTRASONIC  Ø82mm', 90, 48); });
  const nr = new THREE.RingGeometry(3.45, 3.85, 96, 1), nu = nr.attributes.uv, np = nr.attributes.position;
  for (let i = 0; i < nu.count; i++) { const a = Math.atan2(np.getY(i), np.getX(i)), r = Math.hypot(np.getX(i), np.getY(i)); nu.setXY(i, 1 - ((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2), r > 3.6 ? 1 : 0); }
  mesh(nr, shell('#fff', { map: nameT }), [0, 0, 15.02], [0, 0, Math.PI], lens);

  const glass = (tint, o = .2) => new THREE.MeshPhysicalMaterial({ color: tint, roughness: .02, metalness: 0, transparent: true, opacity: o, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, iridescence: .7, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 420] });
  const optics = part('optics', '鏡片群', [0, 0, 7], [0, 3, 13.6]);
  const gA = glass('#cfe6ff', .2), gB = glass('#d8f5e4', .22), gC = glass('#ffeecf', .22);
  const holder = mat('#3c3f43', { metalness: .6, roughness: .4 });
  const el = (z, r, s1, s2, t, m, par) => { const e = mesh(lensGeo(r, s1, s2, t), m, [0, 0, z], null, par); e.castShadow = false; e.renderOrder = 3; mesh(ringGeo(r, r + .22, -t / 2 - .02, t / 2 + .02, 48, .03), holder, [0, 0, z], null, par); return e; };
  el(14, 3.3, .5, -.12, .36, gA, optics); el(13.15, 3.15, .34, .12, .3, gA, optics);
  const vario = part('vario', '變焦鏡組', [0, 0, 7], [0, 2.7, 11.5]);
  el(11.75, 2.5, -.16, -.32, .75, gB, vario); el(10.85, 2.3, .3, .16, .3, gB, vario);
  const foc = part('focusg', '對焦鏡組', [0, 0, 7], [0, -2.4, 7.9]);
  el(8.2, 2.05, .24, .3, .28, gC, foc); el(7.35, 2.05, -.2, -.14, .5, gC, foc);
  const rear = part('rear', '後群鏡片', [0, 0, 7], [0, 2.4, 5.8]); el(5.8, 2.1, .3, .34, .3, gA, rear);
  const usm = part('usm', '超音波對焦馬達', [0, 0, 7], [0, -3.3, 7.6]);
  mesh(ringGeo(2.75, 3.4, 7.1, 7.45), mat('#b87d3a', { metalness: .85, roughness: .32 }), null, null, usm); mesh(ringGeo(2.75, 3.4, 7.5, 7.8), mat('#9aa0a4', { metalness: .85, roughness: .3 }), null, null, usm);
  const board = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#17583e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2f8a63'; g.lineWidth = 2;
    for (let i = 0; i < 70; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { Math.random() > .5 ? x += 40 : y += 40; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#c9a64a'; g.fillRect(x - 2, y - 2, 5, 5); }
  });
  const pcb = mat('#ffffff', { map: board, roughness: .5 }), chip = mat('#17191b', { roughness: .4 });

  // 光圈
  const irisP = part('iris', '光圈葉片（9 片）', [0, 0, 7], [0, 3.4, 9.5]);
  mesh(ringGeo(2.02, 3.5, 9.5, 9.62), holder, null, null, irisP);
  const irisG = new THREE.Group(); irisG.position.z = 9.35; irisP.add(irisG);
  const bs = new THREE.Shape(); bs.moveTo(0, -1.35); bs.lineTo(0, 1.35); bs.quadraticCurveTo(.5, 1.75, 1.15, 1.35); bs.quadraticCurveTo(1.75, 0, 1.3, -1.1); bs.quadraticCurveTo(.6, -1.6, 0, -1.35);
  const bgeo = new THREE.ExtrudeGeometry(bs, { depth: .012, bevelEnabled: false }), bm = mat('#5a6067', { metalness: .85, roughness: .34, side: THREE.DoubleSide }), blades = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, h = new THREE.Group(); h.rotation.z = a; h.position.z = i * .014; irisG.add(h);
    const b = mesh(bgeo, bm, null, null, h); b.rotation.x = .012; mesh(cyl(.07, .07, .05, 10), steelPin(), [1.15, .9, .02], [Math.PI / 2, 0, 0], b); blades.push(b);
  }
  function steelPin() { return mat('#d5d7d8', { metalness: .9, roughness: .25 }); }

  /* ---------- 反光鏡箱 ---------- */
  const mir = part('mirror', '主反光鏡（半透射）', [0, 0, 0], [0, .1, 2.4]);
  const hinge = new THREE.Group(); hinge.position.set(0, 1.35, 1); mir.add(hinge);
  mesh(box(4, .1, 3.4, .03), mat('#2b2e31', { metalness: .4 }), [0, -.07, 1.7], null, hinge);
  const mm = new THREE.MeshPhysicalMaterial({ color: '#dfe8ef', metalness: 1, roughness: .03, envMapIntensity: 1.5 });
  mesh(box(3.8, .03, 3.25), mm, [0, 0, 1.7], null, hinge);
  mesh(cyl(.09, .09, 4.4, 12), steelPin(), null, [0, 0, Math.PI / 2], hinge);
  const sub = new THREE.Group(); sub.position.set(0, -.13, 1.485); hinge.add(sub);
  mesh(box(1.9, .06, 1.4), mm, [0, -.03, .7], null, sub);
  const boxM = shell('#131415', { roughness: .95, metalness: 0 });
  const mbox = part('mbox', '反光鏡箱（消光處理）', [0, 0, 0], [0, -2, 3.2]);
  for (const x of [-1, 1]) mesh(box(.18, 5, 3.1), boxM, [x * 2.45, 0, 2.15], null, mbox);
  mesh(box(4.9, .15, 1.2), boxM, [0, -2.05, 3.05], null, mbox);

  const scr = part('screen', '對焦屏', [0, 1.8, 0], [0, 2.4, 3.5]);
  mesh(box(4, .12, 2.75), mat('#e8eeee', { transparent: true, opacity: .45, roughness: .9 }), [0, 2.44, 2.35], null, scr);
  const fsM = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, transparent: true, map: photoTex, toneMapped: false });
  const quad = (pts, m) => {              // pts：左下、右下、左上、右上
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); g.computeVertexNormals(); return new THREE.Mesh(g, m);
  };
  // 對焦屏上的影像：上下正立、左右相反（由五稜鏡的屋脊面修正）
  scr.add(quad([[-1.8, 2.52, 1.15], [1.8, 2.52, 1.15], [-1.8, 2.52, 3.55], [1.8, 2.52, 3.55]], fsM));

  // 屋脊五稜鏡
  const pr = part('prism', '屋脊五稜鏡', [0, 4.2, 0], [0, 5.3, 3]);
  const P = [[2.6, 1], [2.6, 3.195], [4.79, 4.1], [5.52, 3.6], [4.44, 1]], W2 = 1.95;   // [y,z]
  const pv = [], pi = [];
  P.forEach(([y, z], i) => { const drop = i >= 3 ? 1.15 : 0; pv.push([-W2, y - drop, z], [0, y, z], [W2, y - drop, z]); });
  const tri = (a, b, c) => pi.push(...pv[a], ...pv[b], ...pv[c]);
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; for (const k of [0, 1]) { tri(i * 3 + k, j * 3 + k, i * 3 + k + 1); tri(j * 3 + k, j * 3 + k + 1, i * 3 + k + 1); } }
  for (const k of [0, 2]) for (let i = 1; i < 4; i++) k ? tri(k, (i + 1) * 3 + k, i * 3 + k) : tri(k, i * 3 + k, (i + 1) * 3 + k);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pi, 3)); pg.computeVertexNormals();
  const prism = new THREE.Mesh(pg, new THREE.MeshPhysicalMaterial({ color: '#d6ecff', roughness: .03, transparent: true, opacity: .3, side: THREE.DoubleSide, envMapIntensity: 1.8, clearcoat: 1, depthWrite: false })); prism.renderOrder = 4; pr.add(prism);
  pr.add(new THREE.LineSegments(new THREE.EdgesGeometry(pg, 12), new THREE.LineBasicMaterial({ color: '#eaf6ff', transparent: true, opacity: .75 })));

  const eye = part('eyepiece', '觀景窗接目鏡', [0, 4.2, -6], [0, 3.7, -3.1]);
  el(-.6, .85, .16, .2, .2, gC, eye).parent; eye.children.forEach(c => { c.position.y = 3.7; });
  const ey2 = mesh(lensGeo(.85, .1, .2, .18), gC, [0, 3.7, -1.8], null, eye); ey2.renderOrder = 3;
  mesh(ringGeo(.95, 1.35, -3.15, -2.2, 40), rubber, [0, 3.7, 0], null, eye).scale.x = 1.35;
  const met = part('meter', '測光感應器', [0, 5.6, -1.5], [0, 5.15, .5]);
  mesh(box(1.5, .8, .16), pcb, [0, 5.1, .55], [.5, 0, 0], met); mesh(box(.8, .45, .1), chip, [0, 5.05, .68], [.5, 0, 0], met);

  // AF 模組：分離透鏡把左右光瞳的影像投到兩條線型感測器
  const afm = part('af', '相位差對焦模組', [0, -3.6, 0], [0, -3.3, 1.7]);
  mesh(box(2.6, .25, 1.9), pcb, [0, -3.55, 1.7], null, afm); mesh(box(1.7, .14, 1.2), chip, [0, -3.36, 1.7], null, afm);
  const afLine = new THREE.MeshBasicMaterial({ color: '#ff6a4d' });
  for (const z of [-.33, .33]) { const q = mesh(box(1.2, .03, .12), afLine, [0, -3.28, 1.7 + z], null, afm); q.castShadow = false; const e = mesh(sph(.2, 16, 10), gB, [0, -2.5, 1.7 + z], null, afm); e.scale.y = .5; }
  mesh(box(1.8, .08, 1.3), holder, [0, -2.62, 1.7], null, afm);

  // 快門、感光元件、主機板
  const shp = part('shutter', '縱走式焦平面快門', [0, 0, -2.2], [0, 1.9, .5]);
  const sh = makeShutter(3.8, 2.6, { th: .022 }); sh.group.position.z = .48; shp.add(sh.group);
  const sen = part('sensor', 'CMOS 感光元件 36×24 mm', [0, 0, -5.2], [0, -1.3, 0]);
  mesh(box(4.7, 3.5, .22), mat('#2c2620', { roughness: .5 }), [0, 0, -.16], null, sen);
  mesh(box(4.1, 2.9, .06), mat('#c0a050', { metalness: .9, roughness: .35 }), [0, 0, -.04], null, sen);
  const senM = new THREE.MeshPhysicalMaterial({ color: '#25443f', metalness: .55, roughness: .16, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [250, 600] });
  mesh(new THREE.PlaneGeometry(3.6, 2.4), senM, [0, 0, .0], null, sen).castShadow = false;
  const siM = new THREE.MeshBasicMaterial({ map: photoTex, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
  // 感光元件上的實像：上下顛倒、左右相反
  sen.add(quad([[-1.8, 1.2, .015], [1.8, 1.2, .015], [-1.8, -1.2, .015], [1.8, -1.2, .015]], siM));
  const ir = mesh(box(4, 2.8, .05), glass('#bfe8ff', .12), [0, 0, .16], null, sen); ir.castShadow = false;
  const pb = part('pcb', '主機板與影像處理器', [0, 0, -8.4], [1.5, 1.5, -1]);
  mesh(box(9.4, 6.6, .14), pcb, [.8, -.9, -1], null, pb);
  mesh(box(1.9, 1.9, .2), chip, [1.4, .4, -1.16], null, pb); const cl = face(1.6, .5, logo('IMAGE ENGINE', 1.6, .5, 64), [0, 1, 0], [0, 0, -1]); cl.position.set(1.4, .4, -1.27); pb.add(cl);
  mesh(box(1.9, 1.9, .16), chip, [1.4, .4, -.88], null, pb);
  for (const [x, y, w, h] of [[-1.2, .6, 1.2, .9], [-1.2, -.8, 1.2, .9], [3.7, .7, 1, 1.3], [3.6, -1.6, 1.5, .8], [.6, -2.6, 2.2, .7], [-2.6, -2.6, .8, .8]]) { mesh(box(w, h, .14), chip, [x, y, -1.14], null, pb); mesh(box(w, h, .1), chip, [x, y, -.88], null, pb); }
  const card = part('card', '記憶卡', [-7, 0, -8], [-6.6, .4, -1.2]);
  mesh(box(2.4, 3.2, .21, .05), mat('#20343d', { roughness: .4 }), [-5.6, .3, -1.2], null, card);
  const ct = face(2, 1.5, new THREE.MeshStandardMaterial({ map: tex(256, 192, (g, w, h) => { g.fillStyle = '#e2a72e'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1f21'; g.font = `600 70px ${NUM}`; g.fillText('256GB', 20, 84); g.font = `600 40px ${NUM}`; g.fillText('300 MB/s', 20, 150); }) }), [0, 1, 0], [0, 0, -1]); ct.position.set(-5.6, .5, -1.32); card.add(ct);
  const led = mesh(sph(.12, 12, 8), new THREE.MeshBasicMaterial({ color: '#4a1410' }), [-6.7, -3.2, -2.68], null, back);
  const bat = part('battery', '鋰離子電池', [-5, -6, 3], [-6.2, -3, 4.3]);
  mesh(box(1.9, 5.6, 2, .15), mat('#4b5054', { roughness: .5 }), [-6.2, -1.6, 4.45], null, bat); mesh(box(1.92, 1.6, 2.02, .1), mat('#e2a72e', { roughness: .5 }), [-6.2, -.4, 4.45], null, bat);

  /* ---------- 光線 ---------- */
  const MAXS = 260, dummy = new THREE.Object3D();
  const rayG = new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2);
  const rayM = new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false, toneMapped: false });
  const rays = new THREE.InstancedMesh(rayG, rayM, MAXS); rays.frustumCulled = false; rays.renderOrder = 6; root.add(rays);
  const ph = new THREE.InstancedMesh(sph(1, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), 90); ph.frustumCulled = false; root.add(ph);
  rays.setColorAt(0, new THREE.Color()); ph.setColorAt(0, new THREE.Color());
  const CV = new THREE.Color('#ffc14a'), CA = new THREE.Color('#ff5a43'), CS = new THREE.Color('#6fd6e0'), CB = new THREE.Color('#8a7a64');
  const irisR = N => 1.92 * 1.4 / N;

  function lensPath(h) {
    const zf = S.focusErr * 1.6, vz = vario.position.z, R = irisR(S.iris);
    const a = [[h * 3.1, 34], [h * 3.05, 14], [h * 2.75, 13.1], [h * 2.1, 11.7 + vz], [h * 1.95, 10.8 + vz], [h * 1.75, 9.35]];
    if (Math.abs(h * 1.75) > R + .02) return { pts: a, blocked: true };
    a.push([h * 1.75, 8.2 + foc.position.z], [h * 1.45, 5.8]);
    return { pts: a, zf, y0: h * 1.45 };
  }
  // 後群之後的直線：從 (y0,5.8) 指向焦點 (0,zf)
  const yAt = (p, z) => p.y0 * (z - p.zf) / (5.8 - p.zf);
  const hitZ = (p, f) => { let lo = 0, hi = 5; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; f(m, yAt(p, m)) > 0 ? hi = m : lo = m; } return (lo + hi) / 2; };

  function buildPaths() {
    const out = [], ex = S.explode;
    if (ex > .02) return out;
    const add = (pts, c, x, w) => out.push({ pts: pts.map(([y, z]) => V(x, y, z)), c, w });
    const hs = [-.95, -.5, 0, .5, .95];
    if (S.rays.vf > .02 && S.mirror < .5) for (const h of hs) {
      const p = lensPath(h); if (p.blocked) { add(p.pts, CB, 0, .5); continue; }
      const z = hitZ(p, (z, y) => y - (2.35 - z)), y = yAt(p, z), a = [...p.pts, [y, z]];
      a.push([2.35, 2.35 - yAt(p, 0)]);
      const z0 = 2.35 + h * .4, yr = 5 + .414 * (z0 - 2.35), t = (yr - 3.7 - 2.414 * (z0 - 3.65)) / (1 + 2.414), yo = yr - t;
      a.push([2.6, z0], [yr, z0], [yo, z0 + t], [yo, -.6], [3.7 + (yo - 3.7) * .8, -1.8], [3.7, -7.5]);
      add(a, CV, 0, S.rays.vf);
    }
    if (S.rays.af > .02 && S.mirror < .5) for (const h of [-.62, .62]) {
      const p = lensPath(h); if (p.blocked) { add(p.pts, CB, .25, .5); continue; }
      const z = hitZ(p, (z, y) => z - 1.7 - y), y = yAt(p, z), a = [...p.pts, [y, z]];
      const im = q => [(q - 1.7), yAt(p, q) + 1.7];             // 副反射鏡鏡射
      a.push(im(0), im(-.85), [-3.28, 1.7 + Math.sign(-h) * (.33 + S.focusErr * .22)]);
      add(a, CA, .25, S.rays.af);
    }
    if (S.rays.sensor > .02 && S.mirror > .6 && S.c1 > .5 && S.c2 < .6) for (const x of [0]) for (const h of hs) {
      const p = lensPath(h); if (p.blocked) { add(p.pts, CB, x, .5); continue; }
      add([...p.pts, [yAt(p, .02), .02]], CS, x, S.rays.sensor);
    }
    return out;
  }
  let key = '', paths = [];
  function updateRays(t) {
    const k = [S.iris, S.focusErr, S.mirror > .5, S.c1 > .5, S.c2 < .6, S.explode > .02, S.rays.vf, S.rays.af, S.rays.sensor, vario.position.z, foc.position.z].map(v => typeof v === 'number' ? v.toFixed(3) : v).join();
    if (k !== key) {
      key = k; paths = buildPaths(); let n = 0;
      for (const p of paths) {
        p.len = 0; p.cum = [0];
        for (let i = 0; i < p.pts.length - 1 && n < MAXS; i++) {
          const a = p.pts[i], b = p.pts[i + 1], L = a.distanceTo(b); p.len += L; p.cum.push(p.len); if (L < 1e-3) continue;
          dummy.position.copy(a).lerp(b, .5); dummy.up.set(1, 0, 0); dummy.lookAt(b); const r = p.c === CB ? .018 : .032 * p.w; dummy.scale.set(r, r, L); dummy.updateMatrix();
          // lookAt 以世界座標計算，改用方向四元數避免父層縮放影響
          dummy.quaternion.setFromUnitVectors(V(0, 0, 1), b.clone().sub(a).normalize()); dummy.updateMatrix();
          rays.setMatrixAt(n, dummy.matrix); rays.setColorAt(n++, p.c);
        }
      }
      rays.count = n; rays.visible = n > 0; rays.instanceMatrix.needsUpdate = true; rays.instanceColor.needsUpdate = true;
    }
    let m = 0;
    for (let i = 0; i < paths.length; i++) for (let j = 0; j < 5; j++) {
      const p = paths[i]; if (p.c === CB && j > 1) break; if (m >= 90) break;
      const d = ((t * .16 + j / 5) % 1) * p.len; let s = 0; while (s < p.cum.length - 2 && p.cum[s + 1] < d) s++;
      dummy.position.copy(p.pts[s]).lerp(p.pts[s + 1], clamp((d - p.cum[s]) / (p.cum[s + 1] - p.cum[s] || 1)));
      dummy.scale.setScalar(.085); dummy.quaternion.identity(); dummy.updateMatrix(); ph.setMatrixAt(m, dummy.matrix); ph.setColorAt(m++, p.c);
    }
    ph.count = m; ph.visible = m > 0; ph.instanceMatrix.needsUpdate = true; if (ph.instanceColor) ph.instanceColor.needsUpdate = true;
  }

  /* ---------- 肩部螢幕 ---------- */
  let topKey = '';
  function drawTop() {
    const d = clamp(evDiff(), -3, 3), k = [S.N, S.T, S.ISO, d.toFixed(1), S.flash, S.amode].join(); if (k === topKey) return; topKey = k;
    const g = topC.getContext('2d'), w = 384, h = 224; g.fillStyle = '#aebb9f'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b231a';
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `62px ${LCD}`; g.fillText(S.T >= 1 ? String(S.T) + '"' : String(Math.round(1 / S.T)), 18, 84);
    g.textAlign = 'right'; g.font = `50px ${LCD}`; g.fillText(S.N.toFixed(1), 366, 80); g.font = `600 30px ${NUM}`; g.textAlign = 'left'; g.fillText('ISO', 18, 148); g.font = `38px ${LCD}`; g.fillText(S.ISO, 70, 150); g.font = `600 28px ${NUM}`; g.textAlign = 'right'; g.fillText(S.amode + (S.flash ? '  X-SYNC' : '  ONE SHOT'), 366, 146);
    for (let i = -9; i <= 9; i++) g.fillRect(192 + i * 17 - 1.5, 176, 3, i % 3 ? 10 : 18); g.beginPath(); const px = 192 + d * 51; g.moveTo(px, 198); g.lineTo(px - 9, 214); g.lineTo(px + 9, 214); g.fill();
    topT.needsUpdate = true;
  }

  // 每一格依狀態 S 更新機構
  function update(t) {
    const e = S.explode;
    for (const k in parts) parts[k].g.position.copy(parts[k].ex).multiplyScalar(e);
    vario.position.z += (.6 - (S.f - 24) / 176 * 1.0);
    foc.position.z += clamp(.55 - .9 / Math.max(.8, S.dist), -.3, .5) * .8 + S.focusErr * .5;
    zoomRing.rotation.z = -(S.f - 24) / 176 * 1.3; focusRing.rotation.z = foc.position.z * 2;
    clipPlane.constant = lerp(12, .02, S.cut);
    const al = lerp(1, .1, S.xray);
    for (const m of shellMats) { m.transparent = al < .99; m.opacity = al; m.depthWrite = al > .6; }
    for (const k in parts) parts[k].g.visible = !S.only || S.only.includes(k); if (e >= .5) mid.visible = false;
    hinge.rotation.x = lerp(Math.PI / 4, 0, S.mirror); sub.rotation.x = lerp(Math.PI / 2, .03, S.mirror);
    const R = irisR(S.iris); irisG.rotation.z = R * .55; for (const b of blades) b.position.x = R;
    sh.set(S.c1, S.c2);
    fsM.opacity = (1 - S.mirror) * .92; siM.opacity = S.sensor * .95;
    led.material.color.set(S.write > .02 && Math.sin(t * 22) > 0 ? '#ff3b22' : '#4a1410');
    btn.position.y = 3.46 - (S.seq > .1 && S.seq < .3 ? .14 : S.seq > 0 && S.seq < .12 ? .06 : 0);
    updateRays(t); drawTop();
  }
  root.traverse(o => { if (o.isMesh && o.material.transparent && !shellMats.includes(o.material)) o.castShadow = false; });
  for (const k in parts) hot(parts[k].g, parts[k].label, () => app.onPart && app.onPart(k, parts[k]));
  return { root, parts, update, hide: [rays, ph], lcdM, wheel, mode };
}
