// 園區人物：關節式人偶，會走路、操作設備、拍照，並能對話
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/addons/BufferGeometryUtils.js';
import { S, V, app, box, cyl, sph, hot, lerp, clamp, mesh, mat, T } from './kit.js';
import { CAST } from './content.js';

const PM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
const _c = new THREE.Color();
class VB {                                   // 把同一節肢體的零件合併成單一網格，顏色存進頂點
  constructor() { this.l = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
    _c.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.l.push(g); return this;
  }
  mesh(par) { const m = new THREE.Mesh(mergeGeometries(this.l), PM); m.castShadow = m.receiveShadow = true; par.add(m); return m; }
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
const lathe = p => new THREE.LatheGeometry(p.map(a => new THREE.Vector2(...a)), 18);

export function person(o) {
  const g = new THREE.Group(), k = (o.h || 1.68) / 1.68, skin = o.skin || '#e3b390', hair = o.hair || '#221a17', top = o.top || '#4c6a80', bot = o.bot || '#33383f', shoe = o.shoe || '#2a2523';
  const inn = new THREE.Group(); inn.scale.setScalar(k); g.add(inn);
  const hips = new THREE.Group(); hips.position.y = .9; inn.add(hips);
  const chest = new THREE.Group(); chest.position.y = .06; hips.add(chest);
  const fem = !!o.fem, sh = fem ? .165 : .195;
  const tb = new VB();
  tb.add(lathe([[.001, -.04], [fem ? .165 : .16, -.03], [fem ? .16 : .165, .06], [fem ? .125 : .155, .2], [fem ? .15 : .178, .36], [sh - .01, .46], [sh - .06, .515], [.065, .55], [.052, .58], [.001, .58]]), top, 0, 0, 0, 0, 0, 0, 1, 1, .64);
  tb.add(cyl(.046, .056, .12, 14), skin, 0, .585, 0, .08);
  if (o.collar) tb.add(new THREE.TorusGeometry(.07, .02, 6, 16), o.collar, 0, .555, 0, Math.PI / 2);
  if (!o.skirt) tb.add(cyl(.158, .162, .045, 18), '#231d1a', 0, -.01, 0, 0, 0, 0, 1, 1, .66);
  if (o.vest) { tb.add(lathe([[.17, .02], [.172, .2], [.19, .36], [sh + .004, .455]]), o.vest, 0, 0, 0, 0, 0, 0, 1.03, 1, .69); tb.add(box(.075, .07, .02), '#f0ead8', .075, .36, .125, -.1); }
  if (o.apron) { tb.add(box(.27, .5, .02, .008), o.apron, 0, .08, .118); tb.add(box(.27, .3, .02, .008), o.apron, 0, -.24, .13, -.05); }
  if (o.skirt) tb.add(lathe([[.15, .03], [.2, -.12], [.27, -.42], [.262, -.42], [.15, 0]]), o.skirt, 0, 0, 0, 0, 0, 0, 1, 1, .8);
  if (o.cam) { tb.add(box(.13, .085, .06, .012), '#1b1c1e', 0, .25, .17); tb.add(box(.05, .03, .05), '#1b1c1e', 0, .305, .165); tb.add(cyl(.034, .036, .08, 16), '#2b2d30', 0, .245, .235, Math.PI / 2); tb.add(cyl(.028, .028, .004, 16), '#7fa9c4', 0, .245, .277, Math.PI / 2); for (const s of [-1, 1]) tb.add(cyl(.006, .006, .3, 5), '#b8231c', s * .08, .42, .135, -.18, 0, s * .18); }
  if (o.bag) { tb.add(box(.27, .36, .13, .04), o.bag, 0, .3, -.17); tb.add(box(.2, .15, .05, .02), o.bag, 0, .2, -.25); }
  tb.mesh(chest);
  const head = new THREE.Group(); head.position.y = .615; head.scale.setScalar(1.09); chest.add(head);
  const hb = new VB();
  hb.add(sph(.105, 22, 18), skin, 0, .115, 0, 0, 0, 0, .9, 1.16, .98); hb.add(sph(.07, 14, 10), skin, 0, .045, .022, 0, 0, 0, .92, .8, .95);
  hb.add(sph(.014, 10, 8), skin, 0, .098, .106, 0, 0, 0, .9, 1.25, 1.1); for (const s of [-1, 1]) {
    hb.add(sph(.02, 10, 8), skin, s * .095, .11, 0, 0, 0, 0, .5, 1.2, .8); hb.add(sph(.0155, 12, 8), '#f6f3ee', s * .036, .128, .087, 0, 0, 0, 1.15, .72, .6); hb.add(sph(.0085, 10, 8), o.eye || '#2b1c14', s * .036, .128, .0955, 0, 0, 0, 1, 1, .5);
    hb.add(box(.034, .0035, .006), '#1c1512', s * .036, .1385, .0955, 0, 0, -s * .06); hb.add(box(.034, .006, .008), hair, s * .037, .153, .093, 0, 0, -s * .1);
  }
  hb.add(cap(.006, .026), o.lip || '#b4604f', 0, .056, .0905, 0, 0, Math.PI / 2, 1, 1, .7);
  if (o.hairStyle !== 'bald') hb.add(new THREE.SphereGeometry(.114, 22, 14, 0, 6.2832, 0, 1.72), hair, 0, .132, -.014, -.6, 0, 0, .95, 1.13, 1.04);
  if (o.hairStyle === 'long') hb.add(cap(.09, .15), hair, 0, .0, -.05, .05, 0, 0, 1.02, 1, .55);
  if (o.hairStyle === 'bun') hb.add(sph(.052), hair, 0, .245, -.065);
  if (o.hairStyle === 'tail') hb.add(cap(.03, .16), hair, 0, .07, -.135, .25);
  if (o.glasses) { for (const s of [-1, 1]) { hb.add(new THREE.TorusGeometry(.024, .0032, 6, 18), '#1f1f1f', s * .037, .126, .104); hb.add(box(.004, .004, .1), '#1f1f1f', s * .083, .13, .055); } hb.add(box(.018, .004, .004), '#1f1f1f', 0, .13, .108); }
  if (o.hat) { hb.add(new THREE.SphereGeometry(.12, 20, 10, 0, 6.2832, 0, 1.5), o.hat, 0, .152, -.005, -.1, 0, 0, .95, .95, 1.05); if (o.hatWide) hb.add(cyl(.21, .22, .012, 28), o.hat, 0, .16, 0); else hb.add(cyl(.1, .1, .012, 20), o.hat, 0, .16, .085, .12, 0, 0, .85, 1, 1); }
  if (o.beard) hb.add(sph(.072, 14, 10), hair, 0, .032, .027, 0, 0, 0, .95, .72, .98);
  hb.mesh(head);
  const arms = [], legs = [], sleeve = o.short ? skin : top;
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * (sh + .004), .462, 0); chest.add(a);
    const u = new VB().add(sph(.05, 14, 10), top, 0, -.002, 0, 0, 0, 0, 1, 1.1, 1).add(cyl(.047, .038, .28, 16, true), sleeve, 0, -.14, 0); if (o.short) u.add(cyl(.051, .055, .15, 16), top, 0, -.076, 0); u.mesh(a);
    const e = new THREE.Group(); e.position.y = -.28; a.add(e);
    new VB().add(sph(.0382, 14, 10), sleeve).add(cyl(.0382, .027, .23, 16, true), sleeve, 0, -.115, 0).add(cyl(.022, .024, .06, 10), skin, 0, -.24, 0).add(box(.026, .085, .07, .011), skin, 0, -.29, 0).add(cap(.0105, .042), skin, 0, -.352, .024).add(cap(.011, .05), skin, 0, -.358, .008).add(cap(.0105, .044), skin, 0, -.354, -.008).add(cap(.0095, .032), skin, 0, -.345, -.024).add(cap(.0115, .035), skin, -s * .012, -.292, .046, -.45).mesh(e);
    arms.push({ a, e, s });
    const l = new THREE.Group(); l.position.set(s * .085, -.02, 0); hips.add(l); const lc = o.skirt ? skin : bot;
    new VB().add(sph(.082, 16, 12), lc, 0, 0, 0).add(cyl(.082, .054, .43, 18, true), lc, 0, -.215, 0).mesh(l); const n = new THREE.Group(); n.position.y = -.43; l.add(n);
    new VB().add(sph(.054, 16, 12), lc).add(cyl(.054, .056, .13, 18, true), lc, 0, -.065, 0).add(cyl(.056, .036, .27, 18, true), lc, 0, -.265, -.004).add(box(.085, .07, .23, .03), shoe, 0, -.415, .045).add(box(.09, .02, .24, .008), '#e8e4da', 0, -.445, .045).mesh(n); legs.push({ l, n, s });
  }
  Object.assign(g.userData, { hips, chest, head, arms, legs });
  return g;
}

export function buildPeople(scene) {
  const all = [];
  for (const c of CAST) {
    if (app.lite && c.extra) continue;
    const g = person(c.look); g.position.set(c.at[0], c.at[1] || 0, c.at[2]); g.rotation.y = c.ry || 0; scene.add(g);
    const p = { ...c, g, ph: all.length * 1.7, cyc: all.length, d: 0, wave: 0, talk: false, baseRy: c.ry || 0, pose: 0, dir: 1 };
    if (c.path) { p.pts = c.path.map(a => V(a[0], 0, a[1])); p.len = 0; p.cum = [0]; for (let i = 1; i < p.pts.length; i++) { p.len += p.pts[i].distanceTo(p.pts[i - 1]); p.cum.push(p.len); } p.d = (c.start || 0) * p.len; }
    if (c.balloon) { const b = new THREE.Group(); g.add(b); mesh(sph(.2, 18, 14), mat(c.balloon, { roughness: .25 }), [-.3, 1.75, 0], null, b).scale.y = 1.2; mesh(cyl(.004, .004, 1, 4), mat('#eee'), [-.27, 1.05, .05], [0, 0, .07], b); p.b = b; }
    hot(g, c.name + '：點一下聊聊', () => app.talk && app.talk(p)); all.push(p);
  }
  const aim = (p, sh, el, out = .08) => p.g.userData.arms.forEach(({ a, e, s }, i) => { a.rotation.set(Array.isArray(sh) ? sh[i] : sh, 0, s * out); e.rotation.x = Array.isArray(el) ? el[i] : el; });
  const wp = V(), POSES = [
    u => { u.arms[0].a.rotation.set(0, 0, -.1); u.arms[1].a.rotation.set(-.3, 0, .75); u.arms[1].e.rotation.x = -1.9; u.chest.rotation.y = .18; },
    u => { u.arms[0].a.rotation.set(-2.7, 0, -.35); u.arms[0].e.rotation.x = -.5; u.arms[1].a.rotation.set(0, 0, .15); u.chest.rotation.y = -.3; },
    u => { u.arms[0].a.rotation.set(-.55, 0, .1); u.arms[1].a.rotation.set(-.55, 0, -.1); u.arms[0].e.rotation.x = u.arms[1].e.rotation.x = -1.35; u.chest.rotation.y = .5; },
    u => { u.arms[0].a.rotation.set(-1.5, 0, -1.1); u.arms[1].a.rotation.set(-1.5, 0, 1.1); u.chest.rotation.y = 0; },
  ];
  function update(t, dt) {
    for (const p of all) {
      const u = p.g.userData, br = Math.sin(t * 1.6 + p.ph);
      u.chest.scale.setScalar(1 + br * .006); u.hips.position.y = .9; let look = null;
      if (p.pts && !p.talk) {
        p.d += dt * (p.speed || 1.05) * p.dir; if (p.d > p.len) { p.d = p.len; p.dir = -1; } if (p.d < 0) { p.d = 0; p.dir = 1; }
        let i = 0; while (i < p.cum.length - 2 && p.cum[i + 1] < p.d) i++;
        const a = p.pts[i], b = p.pts[i + 1]; p.g.position.lerpVectors(a, b, (p.d - p.cum[i]) / (p.cum[i + 1] - p.cum[i]));
        const ry = Math.atan2((b.x - a.x) * p.dir, (b.z - a.z) * p.dir); let q = ry - p.g.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); p.g.rotation.y += q * Math.min(1, dt * 5);
        p.cyc += dt * (p.speed || 1.05) * 4.6 / ((p.look.h || 1.68) / 1.68); const w = Math.sin(p.cyc);
        for (const { l, n, s } of u.legs) { const k = w * s; l.rotation.x = -k * .48; n.rotation.x = Math.max(0, Math.sin(p.cyc * 1 + (s > 0 ? 0 : Math.PI) + 2.2)) * .85; }
        for (const { a, e, s } of u.arms) { a.rotation.set(w * s * .42, 0, s * .07); e.rotation.x = -.25 - Math.max(0, -w * s) * .3; } u.hips.position.y = .9 + Math.abs(Math.cos(p.cyc)) * .02 - .01; u.chest.rotation.set(.03, w * .06, 0); u.head.rotation.set(0, -w * .03, 0);
        if (p.look.cam) aim(p, [-.75, -.75], [-1.5, -1.5], -.12);
      } else {
        const sit = p.role === 'sit'; for (const { l, n, s } of u.legs) { l.rotation.set(sit ? -1.5 : 0, 0, s * .03); n.rotation.x = sit ? 1.45 : 0; } if (sit) u.hips.position.y = .52;
        u.chest.rotation.set(sit ? .06 : 0, 0, 0); u.head.rotation.set(0, Math.sin(t * .4 + p.ph) * .22, 0); aim(p, .02 + br * .015, -.15);
        if (sit && !p.talk) { aim(p, [-.72 + Math.sin(t * 7 + p.ph) * .04, -.72 + Math.sin(t * 9) * .04], [-.95, -.95], -.02); }
        if (p.role === 'photo' && !p.talk) { u.chest.rotation.x = .18; u.head.rotation.set(.12, 0, 0); aim(p, [-1.05, -1.0], [-1.25, -1.35], -.16); }
        if (p.role === 'model') { POSES[p.pose % 4](u); u.head.rotation.set(.02, Math.sin(t * .5) * .12, p.pose % 4 === 1 ? .1 : 0); u.chest.rotation.z = Math.sin(t * .8) * .015; }
        if (p.role === 'work' && !p.talk) aim(p, [-.9 + Math.sin(t * 1.2 + p.ph) * .2, -.3], [-.7, -.9 + Math.sin(t * .8) * .2]);
      }
      if (p.b) p.b.rotation.z = Math.sin(t * 1.1) * .06;
      if (p.wave > 0) { p.wave -= dt; const a = u.arms[0]; a.a.rotation.set(-2.75, 0, -.3); a.e.rotation.set(-.35, 0, Math.sin(t * 11) * .45); } else u.arms[0].e.rotation.z = 0;
      if (p.talk || p.wave > 0) { wp.copy(app.camera.position); const ry = Math.atan2(wp.x - p.g.position.x, wp.z - p.g.position.z); let q = ry - p.g.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); if (p.role === 'sit' || p.role === 'model') u.head.rotation.y = clamp(q, -1.1, 1.1); else p.g.rotation.y += q * Math.min(1, dt * 5); }
      else if (!p.pts) { let q = p.baseRy - p.g.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); p.g.rotation.y += q * Math.min(1, dt * 3); }
    }
  }
  return { all, update, find: id => all.find(p => p.id === id) };
}
