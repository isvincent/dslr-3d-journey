// 共用工具：材質、程序貼圖、幾何合併、全域狀態
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/addons/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/three/addons/RoundedBoxGeometry.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const seg = (a, b, v) => clamp((v - a) / (b - a));

// 固定亂數種子：每次載入的街景都一樣
let _s = 20260;
export const rnd = (a = 1, b) => {
  _s = (_s * 16807) % 2147483647;
  const r = (_s - 1) / 2147483646;
  return b === undefined ? r * a : a + r * (b - a);
};
export const pick = arr => arr[Math.floor(rnd(arr.length)) % arr.length];

// 整個網站共用的相機狀態；3D 模型、儀表、面板都讀這一份
export const S = {
  N: 5.6, T: 1 / 250, ISO: 100, f: 50, dist: 5.5, wb: 5200, flash: false,
  mirror: 0, iris: 1.4, c1: 0, c2: 0, focusErr: 0, seq: 0, seqPlay: false, sensor: 0,
  meter: 0, af: 0, view: 'outside', cut: 0, explode: 0, xray: 0, rays: { vf: 0, af: 0, sensor: 0 },
  light: 'day', lens: 0, write: 0, amode: 'Av', ec: 0, only: null,
};
export const LIGHT_EV = { day: 14, dusk: 10, night: 5.5 };
export const evSet = (N = S.N, T = S.T, ISO = S.ISO) => Math.log2(N * N / T) - Math.log2(ISO / 100);
export const evDiff = () => LIGHT_EV[S.light] - evSet();      // 正值＝過曝

export const NS = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const TS = [1 / 8000, 1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4];
export const ISOS = [100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
export const tLabel = t => t >= 1 ? `${t}"` : `1/${Math.round(1 / t)}`;

// 自動曝光：Av 固定光圈、Tv 固定快門、P 兩者都由相機決定；M 不介入
const near = (list, v) => list.reduce((a, b) => Math.abs(Math.log2(b / v)) < Math.abs(Math.log2(a / v)) ? b : a);
export function autoExp() {
  if (S.amode === 'M') return; const k = 2 ** (LIGHT_EV[S.light] - S.ec) * S.ISO / 100;
  if (S.amode === 'P') { let best = 99; for (const n of NS) { const t = n * n / k, c = Math.abs(Math.log2(t * S.f * 2)) + Math.abs(Math.log2(n / 5.6)) * .9; if (c < best) { best = c; S.N = n; } } }
  if (S.amode === 'Tv') S.N = near(NS, Math.sqrt(S.T * k)); else S.T = near(TS, S.N * S.N / k);
}

export const app = { tick: [], hot: [], drag: [], lite: false, time: 0 };

/* ---------- 材質 ---------- */
const mcache = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (!mcache.has(key)) mcache.set(key, new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: 0, ...o }));
  return mcache.get(key);
}
export function tex(w, h, draw, { repeat, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = aniso;
  return t;
}
export const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
export const NUM = '"Barlow Condensed","Noto Sans TC",sans-serif';
export const LCD = 'DSEG7,monospace';

export const T = {};
export function makeTextures() {
  T.leather = tex(256, 256, (g, w, h) => {           // 機身仿皮顆粒
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      const x = rnd(w), y = rnd(h), r = rnd(2.5, 6);
      const gr = g.createRadialGradient(x - 1, y - 1, 0, x, y, r);
      gr.addColorStop(0, '#c8c8c8'); gr.addColorStop(.7, '#8a8a8a'); gr.addColorStop(1, 'rgba(30,30,30,.55)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }, { repeat: [.5, .5], srgb: false });
  T.grain = tex(128, 128, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = 110 + rnd(50); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }, { repeat: [1.2, 1.2], srgb: false });
  T.pave = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f8d86'; g.fillRect(0, 0, w, h);
    const n = 8, s = w / n;
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
      const v = 172 + rnd(34); g.fillStyle = `rgb(${v},${v - 3},${v - 11})`;
      g.fillRect(i * s + (j % 2) * s / 2 + 1.5, j * s + 1.5, s - 3, s - 3);
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '40,38,34' : '255,252,240'},${rnd(.02, .12)})`; g.fillRect(rnd(w), rnd(h), rnd(1, 4), rnd(1, 4)); }
  }, { repeat: [16, 16] });
  T.brick = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9b8a6'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) {
      const v = rnd(-16, 16); g.fillStyle = `rgb(${168 + v},${82 + v * .8},${62 + v * .7})`;
      g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14);
    }
  }, { repeat: [.5, .5] });
  T.stucco = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(90,80,60,${rnd(.01, .05)})`; const r = rnd(3, 22); g.fillRect(rnd(w), rnd(h), r, r * rnd(.4, 2)); }
  }, { repeat: [.4, .4] });
  T.wood = tex(256, 256, (g, w, h) => {
    for (let i = 0; i < 6; i++) {
      const v = rnd(-12, 12); g.fillStyle = `rgb(${150 + v},${108 + v},${70 + v})`; g.fillRect(i * w / 6, 0, w / 6 - 1.5, h);
      for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(70,42,20,${rnd(.04, .16)})`; g.fillRect(i * w / 6 + rnd(w / 6), 0, rnd(.6, 2), h); }
    }
  }, { repeat: [.5, .5] });
  T.roof = tex(128, 128, (g, w, h) => {
    g.fillStyle = '#7d3c2b'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = rnd(-14, 14); g.fillStyle = `rgb(${158 + v},${78 + v},${54 + v})`; g.beginPath(); g.ellipse(i * 16 + 8, j * 16 + 6, 7, 9, 0, 0, 7); g.fill(); }
  }, { repeat: [.6, .6] });
  T.grass = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#7f955b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = rnd(-26, 26); g.fillStyle = `rgba(${116 + v},${142 + v},${78 + v * .6},.5)`; g.fillRect(rnd(w), rnd(h), 1.5, rnd(2, 6)); }
  }, { repeat: [60, 60] });
  T.glow = tex(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}

/* ---------- 幾何 ---------- */
export const box = (w, h, d, r = 0) => r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
export const cyl = (r1, r2, h, n = 24, open = false) => new THREE.CylinderGeometry(r1, r2, h, n, 1, open);
export const sph = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
export function mesh(geo, material, pos, rot, parent) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// 靜態幾何依材質合併，減少 draw call。UV 可換成世界尺寸（1 單位＝1 公尺）
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export class Batch {
  constructor() { this.map = new Map(); this.base = new THREE.Matrix4(); }
  at(x = 0, y = 0, z = 0, ry = 0) { this.base.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, worldUV = true) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    _m.compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(1, 1, 1));
    if (worldUV && material.map) {
      g.applyMatrix4(_m);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        if (ay > ax && ay > az) u.setXY(i, p.getX(i), p.getZ(i));
        else if (ax > az) u.setXY(i, p.getZ(i), p.getY(i));
        else u.setXY(i, p.getX(i), p.getY(i));
      }
      g.applyMatrix4(this.base);
    } else g.applyMatrix4(_m.premultiply(this.base));
    if (!this.map.has(material)) this.map.set(material, []);
    this.map.get(material).push(g);
    return this;
  }
  build(parent, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [m, list] of this.map) {
      const mm = new THREE.Mesh(mergeGeometries(list), m);
      mm.castShadow = cast && !m.transparent; mm.receiveShadow = receive;
      parent.add(mm); out.push(mm);
    }
    this.map.clear();
    return out;
  }
}

// 可點選物件：滑鼠移入會顯示名稱，點選執行 fn
export function hot(obj, name, fn) { obj.userData.hot = { name, fn }; app.hot.push(obj); return obj; }

// 畫在平面上的文字招牌
export function sign(text, { w = 3, h = .7, bg = '#26292b', fg = '#f1efe8', px = 128, font = 700, sub } = {}) {
  const t = tex(Math.round(px * w / h), px, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = H * (sub ? .46 : .6); g.font = `${font} ${s}px ${FONT}`;
    const mw = g.measureText(text).width; if (mw > W * .9) { s *= W * .9 / mw; g.font = `${font} ${s}px ${FONT}`; }
    g.fillText(text, W / 2, H * (sub ? .38 : .53));
    if (sub) { g.font = `600 ${H * .24}px ${NUM}`; g.fillText(sub, W / 2, H * .78); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .6, emissive: '#fff', emissiveMap: t, emissiveIntensity: .12 }));
  m.userData.sign = true;
  return m;
}
