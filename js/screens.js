// 儀表板與顯示器：每個螢幕是一張 canvas，同時貼在 3D 場景與說明面板
import * as THREE from 'three';
import { S, app, clamp, lerp, FONT, NUM, LCD, evDiff, evSet, LIGHT_EV, NS, TS, ISOS, tLabel } from './kit.js';

export const C = { bg: '#15191b', line: '#3a4347', dim: '#8f9a9c', ink: '#eceae3', amber: '#f0b23c', teal: '#58b7ae', red: '#ee5a42', blue: '#6fa8dc', green: '#7fbf6a' };
export const SC = {};
export function screen(name, title, draw, w = 512, h = 320) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = SC[name] = { c, t, title, w, h, mat: new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), redraw() { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = C.bg; g.fillRect(0, 0, w, h); g.fillStyle = C.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 22px ${FONT}`; if (title) g.fillText(title, 20, 34); draw(g, w, h); t.needsUpdate = true; } };
  return s;
}
const txt = (g, s, x, y, px, col = C.ink, al = 'left', f = FONT, wt = 600) => { g.fillStyle = col; g.textAlign = al; g.font = f === LCD ? `${px}px ${LCD}` : `${wt} ${px}px ${f}`; g.fillText(s, x, y); };
export { txt };

export const PH = [[0, .12, '半按：對焦與測光', '0'], [.12, .2, '全按：下達指令', '0–5 ms'], [.2, .34, '反光鏡抬起、光圈收縮', '5–55 ms'], [.34, .46, '前簾開啟', '55–59 ms'], [.46, .54, '曝光中', '依快門速度'], [.54, .68, '後簾關閉', '約 3–4 ms'], [.68, .79, '反光鏡落下、光圈全開', '約 50 ms'], [.79, .9, '讀出與影像處理', '約 100 ms'], [.9, 1.001, '寫入記憶卡', '背景進行']];
export const phase = p => PH.find(a => p >= a[0] && p < a[1]) || PH[0];
export const c2Start = () => .34 + (S.T >= 1 / 200 ? .2 : Math.max(.014, .12 * S.T * 250));

export function buildScreens(photo) {
  const hist = { l: new Float32Array(64), r: new Float32Array(64), g: new Float32Array(64), b: new Float32Array(64), max: 1, over: 0, under: 0 };
  app.hist = hist;
  app.calcHist = () => {
    const d = photo.data; for (const k of ['l', 'r', 'g', 'b']) hist[k].fill(0); let n = 0, o = 0, u = 0;
    for (let i = 0; i < d.length; i += 24) { const l = d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722; hist.l[l >> 2]++; hist.r[d[i] >> 2]++; hist.g[d[i + 1] >> 2]++; hist.b[d[i + 2] >> 2]++; n++; if (l > 250) o++; if (l < 5) u++; }
    let m = 0; for (let i = 1; i < 63; i++) m = Math.max(m, hist.l[i], hist.r[i], hist.g[i], hist.b[i]); hist.max = Math.max(m, n / 40); hist.over = o / n; hist.under = u / n;
  };
  const lc = document.createElement('canvas'); lc.width = photo.dw; lc.height = photo.dh; const lg = lc.getContext('2d'), li = lg.createImageData(photo.dw, photo.dh); let st = -1;
  app.liveCanvas = () => { if (st !== photo.stamp) { st = photo.stamp; const r = photo.dw * 4; for (let y = 0; y < photo.dh; y++) li.data.set(photo.data.subarray((photo.dh - 1 - y) * r, (photo.dh - y) * r), y * r); lg.putImageData(li, 0, 0); } return lc; };
  screen('live', '', (g, w, h) => {
    g.drawImage(app.liveCanvas(), 0, 0, w, h - 40); g.fillStyle = '#000'; g.fillRect(0, h - 40, w, 40);
    txt(g, tLabel(S.T), 20, h - 11, 25, C.green, 'left', NUM); txt(g, 'F' + S.N, 126, h - 11, 25, C.green, 'left', NUM); txt(g, 'ISO ' + S.ISO, 216, h - 11, 25, C.green, 'left', NUM); txt(g, Math.round(S.f) + ' mm', w - 20, h - 11, 25, C.green, 'right', NUM);
    g.strokeStyle = '#fff'; g.lineWidth = 2; const X = w / 2, Y = (h - 40) / 2; g.strokeRect(X - 16, Y - 12, 32, 24);
  });
  screen('hist', '直方圖', (g, w, h) => {
    const x0 = 24, y0 = h - 48, W = w - 48, H = h - 112; g.strokeStyle = C.line; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(x0 + W * i / 4, y0 - H); g.lineTo(x0 + W * i / 4, y0); g.stroke(); }
    const plot = (a, col, fill) => { g.beginPath(); g.moveTo(x0, y0); for (let i = 0; i < 64; i++) g.lineTo(x0 + W * i / 63, y0 - Math.min(1, a[i] / hist.max) * H); g.lineTo(x0 + W, y0); if (fill) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); } };
    plot(hist.l, 'rgba(236,234,227,.32)', 1); plot(hist.r, C.red); plot(hist.g, C.green); plot(hist.b, C.blue);
    txt(g, '暗部', x0, h - 18, 18, C.dim); txt(g, '亮部', x0 + W, h - 18, 18, C.dim, 'right');
    const msg = hist.over > .12 ? [`亮部溢出 ${Math.round(hist.over * 100)}%`, C.red] : hist.under > .3 ? [`暗部全黑 ${Math.round(hist.under * 100)}%`, C.blue] : ['階調分布正常', C.green]; txt(g, msg[0], w - 24, 34, 20, msg[1], 'right');
  });
  screen('timing', '快門時序', (g, w, h) => {
    const x0 = 122, W = w - x0 - 22, y0 = 58, rh = (h - y0 - 48) / 7, X = p => x0 + p * W, cs = c2Start();
    const rows = [['對焦馬達', [[.02, .11]], C.teal], ['反光鏡', [[.2, .79]], C.ink, [.32, .68]], ['光圈', [[.2, .79]], C.amber, [.33, .7]], ['前簾', [[.34, .46]], C.green], ['後簾', [[cs, cs + .12]], C.red], ['感光曝光', [[.34, cs + .12]], C.amber], ['讀出寫入', [[.79, 1]], C.blue]];
    rows.forEach(([n, sg, col, ramp], i) => { const y = y0 + i * rh; txt(g, n, 20, y + rh * .68, 17, C.dim); g.fillStyle = '#20272a'; g.fillRect(x0, y + 4, W, rh - 8); g.fillStyle = col; for (const [a, b] of sg) { if (ramp) { g.beginPath(); g.moveTo(X(a), y + rh - 4); g.lineTo(X(ramp[0]), y + 4); g.lineTo(X(ramp[1]), y + 4); g.lineTo(X(b), y + rh - 4); g.fill(); } else g.fillRect(X(a), y + 4, X(Math.min(1, b)) - X(a), rh - 8); } });
    g.fillStyle = '#fff'; g.fillRect(X(S.seq) - 1.5, y0 - 6, 3, h - y0 - 40); const p = phase(S.seq); txt(g, S.seq > 0 ? p[2] : '待機', x0, h - 16, 19, C.ink); txt(g, S.seq > 0 ? p[3] : '', w - 22, h - 16, 19, C.amber, 'right');
  });
  screen('gauge', '曝光三角', (g, w, h) => {
    const col = [C.amber, C.teal, C.blue], v = [NS.indexOf(S.N) / (NS.length - 1), TS.indexOf(S.T) / (TS.length - 1), ISOS.indexOf(S.ISO) / (ISOS.length - 1)], a = [1 - v[0], v[1], v[2]], tl = ['光圈', '快門', 'ISO'], val = ['f/' + S.N, tLabel(S.T), '' + S.ISO];
    for (let i = 0; i < 3; i++) { const x = 92 + i * 164, y = 142, r = 60; g.lineWidth = 13; g.lineCap = 'butt'; g.strokeStyle = '#2a3235'; g.beginPath(); g.arc(x, y, r, 2.36, 7.07); g.stroke(); g.strokeStyle = col[i]; g.beginPath(); g.arc(x, y, r, 2.36, 2.36 + Math.max(.02, a[i]) * 4.71); g.stroke(); txt(g, val[i], x, y + 10, 30, C.ink, 'center', NUM); txt(g, tl[i], x, y + 58, 18, C.dim, 'center'); }
    const y = 262, d = clamp(evDiff(), -3.4, 3.4); for (let i = -9; i <= 9; i++) { g.fillStyle = i % 3 ? C.line : C.ink; g.fillRect(w / 2 + i * 22 - 1, y, 2, i % 3 ? 10 : 18); } for (const n of [-3, 0, 3]) txt(g, n > 0 ? '+3' : '' + n, w / 2 + n * 66, y - 9, 18, C.dim, 'center', NUM); g.fillStyle = Math.abs(d) < .7 ? C.green : C.red; g.beginPath(); const x = w / 2 + d * 66; g.moveTo(x, y + 22); g.lineTo(x - 11, y + 40); g.lineTo(x + 11, y + 40); g.fill();
  });
  screen('af', '相位差波形', (g, w, h) => {
    const e = S.focusErr, f = x => { const u = x * 9; return .5 + .28 * Math.sin(u * 1.3) * Math.exp(-((x - .5) ** 2) * 9) + .3 * Math.exp(-((x - .45) ** 2) * 160) - .2 * Math.exp(-((x - .62) ** 2) * 240); }, x0 = 24, W = w - 48, y0 = 250, H = 170;
    for (const [s, c] of [[-1, C.amber], [1, C.teal]]) { g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 120; i++) { const u = i / 120; g.lineTo(x0 + u * W, y0 - f(u - s * e * .12) * H * (1 - Math.abs(e) * .25)); } g.stroke(); }
    txt(g, '左側光束', w - 200, 34, 18, C.amber); txt(g, '右側光束', w - 104, 34, 18, C.teal);
    const ok = Math.abs(e) < .05; txt(g, ok ? '合焦' : e > 0 ? '焦點在感光面之前' : '焦點在感光面之後', 24, h - 22, 22, ok ? C.green : C.red); txt(g, `相位差 ${(e * 420).toFixed(0)} µm`, w - 24, h - 22, 21, C.dim, 'right', NUM);
  });
  S.metermode = 'eval';
  screen('meter', '測光', (g, w, h) => {
    const X = 20, Y = 52, W = 300, H = 200; g.drawImage(app.liveCanvas(), X, Y, W, H); g.lineWidth = 2; const m = S.metermode; g.strokeStyle = C.amber;
    if (m === 'eval') { g.globalAlpha = .75; for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo(X + W * i / 7, Y); g.lineTo(X + W * i / 7, Y + H); g.stroke(); } for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(X, Y + H * i / 5); g.lineTo(X + W, Y + H * i / 5); g.stroke(); } g.globalAlpha = 1; }
    else { const r = m === 'spot' ? 19 : 62; g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.rect(X, Y, W, H); g.arc(X + W / 2, Y + H / 2, r, 0, 7, true); g.fill(); g.beginPath(); g.arc(X + W / 2, Y + H / 2, r, 0, 7); g.stroke(); }
    const d = photo.data, dw = photo.dw, dh = photo.dh; let s = 0, n = 0; for (let y = 4; y < dh; y += 8) for (let x = 4; x < dw; x += 8) { const u = (x / dw - .5) * 1.5, v = y / dh - .5, r = Math.hypot(u, v), k = m === 'eval' ? 1 : m === 'spot' ? +(r < .1) : Math.exp(-r * r * 9); const i = (y * dw + x) * 4, l = (d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255; s += k * l ** 2.2; n += k; }
    const L = s / n || .001, ev = Math.log2(L / .2); txt(g, '測得亮度', 342, 82, 18, C.dim); txt(g, (L * 100).toFixed(0) + '%', 342, 120, 38, C.ink, 'left', NUM); txt(g, '與中灰相差', 342, 162, 18, C.dim); txt(g, (ev > 0 ? '+' : '') + ev.toFixed(1) + ' EV', 342, 200, 38, Math.abs(ev) < 1 ? C.green : C.red, 'left', NUM); g.fillStyle = '#767676'; g.fillRect(342, 218, 148, 34); txt(g, '18% 中灰', 416, 242, 17, '#fff', 'center');
    txt(g, { eval: '評價測光：分區綜合判斷', center: '中央重點測光', spot: '點測光：只看中央小圓' }[m], 20, h - 24, 20, C.ink);
  });
  screen('status', '機身狀態', (g, w, h) => {
    const r = [['場景亮度', 'EV ' + LIGHT_EV[S.light]], ['目前設定', 'EV ' + evSet().toFixed(1)], ['焦距', Math.round(S.f) + ' mm'], ['對焦距離', S.dist > 150 ? '∞' : S.dist.toFixed(1) + ' m'], ['反光鏡', S.mirror > .5 ? '抬起' : '落下'], ['電池', '86%']];
    r.forEach(([a, b], i) => { const x = 24 + (i % 2) * 244, y = 84 + Math.floor(i / 2) * 82; txt(g, a, x, y, 18, C.dim); txt(g, b, x, y + 36, 32, C.ink, 'left', /[一-龥]/.test(b) ? FONT : NUM); });
  });
}
