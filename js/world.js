// 攝影園區與老街：天空、日夜光線、建築、電車、摩天輪、噴泉
import * as THREE from 'three';
import { S, T, V, app, mat, tex, box, cyl, sph, mesh, Batch, hot, sign, rnd, pick, lerp, clamp, FONT, NUM } from './kit.js';

const PRE = {
  day:   { dir: [.62, .62, -.42], sun: '#fff1d8', si: 3.6, hs: '#cfe4ff', hg: '#a39a84', hi: .75, top: '#3f7fc4', mid: '#9cc7e8', bot: '#e9efe9', fog: '#c9dbe4', env: .62, win: 0, lamp: 0, star: 0, cloud: .75, exp: .95 },
  dusk:  { dir: [.8, .2, -.42], sun: '#ff9a4e', si: 3.3, hs: '#b8a9d8', hg: '#8a6a58', hi: .75, top: '#3b4a86', mid: '#d48a83', bot: '#ffca86', fog: '#d9a595', env: .6, win: 1.3, lamp: 1.1, star: .12, cloud: .85, exp: 1 },
  night: { dir: [-.4, .7, -.35], sun: '#9db8ff', si: .75, hs: '#5a6ea8', hg: '#3a3340', hi: .62, top: '#070c22', mid: '#15204a', bot: '#38406a', fog: '#1c2546', env: .5, win: 2.1, lamp: 2.4, star: 1, cloud: .25, exp: 1.12 },
};

export function buildWorld(scene, renderer) {
  const W = { movers: [], winMats: [], lampMats: [], glows: [] };
  /* ---------- 天空 ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, dir: { value: V(0, 1, 0) }, star: { value: 0 }, cloud: { value: 0 }, t: { value: 0 }, disc: { value: 1 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `varying vec3 d;uniform vec3 top,mid,bot,sunC,dir;uniform float star,cloud,t,disc;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+1.7;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);
        vec3 c=mix(bot,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.12,.75,y));
        float s=max(dot(v,dir),0.);c+=sunC*(pow(s,6.)*.16+pow(s,60.)*.35+smoothstep(.9993,.9996,s)*8.*disc);
        if(v.y>.02){vec2 q=v.xz/(v.y+.18)*1.5+t*.004;float k=smoothstep(.5,.82,fb(q))*smoothstep(.02,.2,v.y);c=mix(c,mix(bot,vec3(1.),.55)*(1.+.2*s),k*cloud);
          vec2 g=floor(v.xz/(v.y+.4)*130.);float r=h(g);c+=star*step(.9965,r)*(.4+.6*h(g+3.))*(1.-k);}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  scene.fog = new THREE.Fog('#ccd', 90, 330);
  const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(app.lite ? 1536 : 3072); const sc = sun.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 190; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target); sun.target.position.set(0, 0, 10);
  // 傍晚與夜間的展場補光，跟著注視點移動
  const fill = app.fill = new THREE.PointLight('#ffe2b8', 0, 34, 1.5); scene.add(fill);
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(hemi);
  const pm = new THREE.PMREMGenerator(renderer), envs = {}, envScene = new THREE.Scene();
  const gm = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); gm.position.y = -6; envScene.add(gm);
  // 天空中的柔光板，讓鏡片與金屬有清楚的反光
  const pan = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); pan.position.set(70, 60, 50); pan.lookAt(0, 0, 0); envScene.add(pan);
  W.setLight = k => {
    const p = PRE[k]; S.light = k; const u = sky.material.uniforms, d = V(...p.dir).normalize();
    u.top.value.set(p.top); u.mid.value.set(p.mid); u.bot.value.set(p.bot); u.sunC.value.set(p.sun); u.dir.value.copy(d); u.star.value = p.star; u.cloud.value = p.cloud; u.disc.value = k === 'night' ? .25 : 1;
    sun.position.copy(d).multiplyScalar(95).add(sun.target.position); sun.color.set(p.sun); sun.intensity = p.si;
    hemi.color.set(p.hs); hemi.groundColor.set(p.hg); hemi.intensity = p.hi; scene.fog.color.set(p.fog); renderer.toneMappingExposure = p.exp;
    if (!envs[k]) { gm.material.color.set(p.hg).multiplyScalar(.6); pan.material.color.set(p.sun).multiplyScalar(k === 'night' ? 1.4 : 3); u.disc.value = 0; const par = sky.parent; envScene.add(sky); envs[k] = pm.fromScene(envScene, .02, 1, 900).texture; par.add(sky); u.disc.value = k === 'night' ? .25 : 1; }
    scene.environment = envs[k]; scene.environmentIntensity = p.env;
    W.winMats.forEach(m => m.emissiveIntensity = p.win * (m.userData.k || 1)); W.lampMats.forEach(m => m.emissiveIntensity = .15 + p.lamp * 2.2); W.glows.forEach(s => { s.material.opacity = Math.min(.75, p.lamp * .3); s.visible = p.lamp > 0; });
    app.fillI = { day: 0, dusk: 22, night: 62 }[k]; app.shadowDirty = 3;
  };

  /* ---------- 地面 ---------- */
  const flat = (r, m, y, x = 0, z = 0, r0 = 0) => { const g = r0 ? new THREE.RingGeometry(r0, r, 96) : new THREE.CircleGeometry(r, 96); const o = mesh(g, m, [x, y, z], [-Math.PI / 2, 0, 0], scene); o.castShadow = false; return o; };
  flat(330, mat('#ffffff', { map: T.grass, roughness: 1 }), -.03);
  flat(31, mat('#ffffff', { map: T.pave, roughness: .88 }), 0);
  const stone = mat('#cfcac0', { roughness: .7 }), dark = mat('#4c4f52', { roughness: .6 });
  flat(31.6, stone, .012, 0, 0, 30.6); flat(17.4, dark, .012, 0, 0, 17.1); flat(10.6, stone, .012, 0, 0, 10.2);
  const B = new Batch(), asphalt = mat('#5b5d60', { roughness: .95 }), curb = mat('#bdb8ad'), steel = mat('#8f9599', { metalness: .85, roughness: .35 });
  B.add(box(190, .1, 9.5), asphalt, 0, -.02, 37); B.add(box(7.6, .1, 60), asphalt, 0, -.03, 70);
  for (const s of [-1, 1]) B.add(box(90, .18, 1), curb, s * 49.5, .05, 42.1);
  B.add(box(190, .16, .6), curb, 0, .02, 32.1);
  for (const z of [35.3, 36.8]) B.add(box(190, .06, .09), steel, 0, .05, z);
  for (let x = -92; x < 92; x += 5) B.add(box(2.2, .02, .12), stone, x, .045, 39.4);
  for (let i = 0; i < 6; i++) B.add(box(.6, .02, 3), stone, -3 + i * 1.2, .05, 34);

  /* ---------- 老街建築 ---------- */
  const winTex = tex(128, 192, (g, w, h) => {
    g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); g.fillStyle = '#31424c'; for (const [x, y] of [[10, 12], [68, 12], [10, 72], [68, 72], [10, 132], [68, 132]]) g.fillRect(x, y, 50, 50);
    g.fillStyle = 'rgba(190,220,235,.35)'; g.beginPath(); g.moveTo(10, 62); g.lineTo(60, 12); g.lineTo(40, 12); g.lineTo(10, 40); g.fill();
  });
  const winE = tex(128, 192, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc778'; for (const [x, y] of [[10, 12], [68, 12], [10, 72], [68, 72], [10, 132], [68, 132]]) g.fillRect(x, y, 50, 50); });
  const winM = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winE, emissive: '#fff', emissiveIntensity: 0, roughness: .35 });
  const winOff = new THREE.MeshStandardMaterial({ map: winTex, roughness: .3 }); W.winMats.push(winM);
  const shopIn = new THREE.MeshStandardMaterial({ map: tex(256, 160, (g, w, h) => {
    g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, h); for (let r = 0; r < 3; r++) { g.fillStyle = '#3b281a'; g.fillRect(0, 42 + r * 44, w, 5); for (let x = 6; x < w - 14; x += rnd(12, 22)) { g.fillStyle = pick(['#d9b25a', '#b4452f', '#4c7a6a', '#e8dcc0', '#35506b', '#c77f3a']); const hh = rnd(16, 34); g.fillRect(x, 42 + r * 44 - hh, rnd(8, 15), hh); } }
  }), emissive: '#ffb765', emissiveIntensity: 0, roughness: .8 }); shopIn.emissiveMap = shopIn.map; shopIn.userData.k = .8; W.winMats.push(shopIn);
  const trimM = mat('#ece4d2', { roughness: .75 }), brick = mat('#ffffff', { map: T.brick, roughness: .9 }), roofM = mat('#ffffff', { map: T.roof, roughness: .85 }), door = mat('#5a3a24');
  const walls = ['#e9d9b8', '#d9c3a0', '#c9d3c4', '#e6c9b4', '#d5d8d6'].map(c => mat(c, { map: T.stucco, roughness: .92 }));
  const awn = ['#8c3b2c', '#2f5b57', '#c98f3a', '#3b4f6b'].map(c => mat(c, { roughness: .85, side: THREE.DoubleSide }));
  const names = ['老街相館', '和平豆花', '崁津茶行', '木藝工坊', '順發布莊', '光影書房', '鏡頭維修', '永盛餅舖', '底片暗房', '紅豆冰室', '豆干本舖', '手作陶坊'];
  function pediment(w, k) {                 // 巴洛克式山牆
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, .7); s.quadraticCurveTo(-w * .3, .7, -w * .26, 1.3);
    if (k % 3 === 0) { s.quadraticCurveTo(-w * .16, 2.2, 0, 2.3); s.quadraticCurveTo(w * .16, 2.2, w * .26, 1.3); }
    else if (k % 3 === 1) { s.lineTo(-w * .2, 1.6); s.lineTo(0, 2.5); s.lineTo(w * .2, 1.6); s.lineTo(w * .26, 1.3); }
    else { s.lineTo(-w * .2, 1.5); s.lineTo(-w * .2, 2.1); s.lineTo(w * .2, 2.1); s.lineTo(w * .2, 1.5); s.lineTo(w * .26, 1.3); }
    s.quadraticCurveTo(w * .3, .7, w / 2, .7); s.lineTo(w / 2, 0); return new THREE.ExtrudeGeometry(s, { depth: .35, bevelEnabled: false });
  }
  const archS = w => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, 3.6); s.lineTo(w / 2, 3.6); s.lineTo(w / 2, 0); s.lineTo(w / 2 - .4, 0); s.lineTo(w / 2 - .4, 1.7); s.absarc(0, 1.7, w / 2 - .4, 0, Math.PI, false); s.lineTo(-w / 2 + .4, 0); return new THREE.ExtrudeGeometry(s, { depth: .45, bevelEnabled: false, curveSegments: 14 }); };
  function shop(x, z, ry, k, { w = 5.6, d = 9, fl = 2 } = {}) {      // 正面朝本地 -z
    B.at(x, .1, z, ry); const wall = k % 4 === 1 ? walls[k % 5] : k % 2 ? brick : walls[(k * 3) % 5], H = 3.6 + fl * 3.1;
    B.add(box(w, H - 3.6, d), wall, 0, 3.6 + (H - 3.6) / 2, d / 2); B.add(box(w, 3.6, d - 2.8), wall, 0, 1.8, d / 2 + 1.4);
    B.add(archS(w), k % 2 ? brick : trimM, 0, 0, 0); B.add(box(w, .16, 2.8), stone, 0, 0, 1.4);
    B.add(box(w - 1.6, 2.5, .1), shopIn, 0, 1.45, 2.75, 0, 0, 0, false); B.add(box(.9, 2.4, .16), door, w / 2 - 1.1, 1.3, 2.72);
    B.add(box(w + .16, .3, .5), trimM, 0, 3.7, .1);
    for (let f = 0; f < fl; f++) { const n = k % 3 === 2 ? 2 : 3; for (let i = 0; i < n; i++) { const wx = (i - (n - 1) / 2) * (w / (n + .25)), y = 3.7 + f * 3.1 + 1.65; B.add(box(1.02, 1.75, .12), rnd() > .35 ? winM : winOff, wx, y, -.02, 0, 0, 0, false); B.add(box(1.3, .14, .32), trimM, wx, y - .95, -.08); B.add(box(1.3, .2, .28), trimM, wx, y + .98, -.06); }
      B.add(box(w + .1, .22, .4), trimM, 0, 3.7 + (f + 1) * 3.1, 0); }
    for (const s of [-1, 1]) B.add(box(.36, H - 3.6, .3), k % 2 ? trimM : wall, s * (w / 2 - .18), 3.6 + (H - 3.6) / 2, -.05);
    B.add(pediment(w, k), k % 2 ? brick : trimM, 0, H, -.12); B.add(box(1.2, .8, .1), trimM, 0, H + 1.1, -.17);
    const r = new THREE.CylinderGeometry(w * .62, w * .62, d - .8, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI); r.scale(.9, .32, 1); B.add(r, roofM, 0, H + .55, d / 2 + .3);
    if (k % 2 === 0) { const a = awn[k % 4]; for (let i = 0; i < 1; i++) B.add(box(w - .9, .06, 1.5), a, 0, 3.1, -.75, -.32); }
    const nm = names[k % names.length], sg = sign(nm, { w: 2.9, h: .74, bg: pick(['#5b2018', '#1f3b38', '#2a2320', '#6a4a16']), fg: '#f4e6bd' });
    sg.position.set(0, 4.02, -.3).applyAxisAngle(V(0, 1, 0), ry).add(V(x, .1, z)); sg.rotation.y = ry + Math.PI; scene.add(sg); W.winMats.push(sg.material); sg.material.userData.k = .5;
    B.at();
  }
  let k = 0;
  for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { shop(s * (7.4 + i * 5.7), 43, 0, k, { fl: 1 + (k * 5 + 1) % 3 % 2 + (k % 5 === 0 ? 1 : 0) }); k++; }
    for (let i = 0; i < 3; i++) { shop(s * 4.6, 55.2 + i * 5.7, s > 0 ? Math.PI / 2 : -Math.PI / 2, k, { d: 7, fl: 2 }); k++; } }

  // 鐘樓
  const tw = [0, 82]; B.at(tw[0], 0, tw[1]);
  B.add(box(6, 13, 6), brick, 0, 6.5, 0); B.add(box(6.6, .6, 6.6), trimM, 0, 13.1, 0); B.add(box(4.8, 5.5, 4.8), trimM, 0, 16, 0); B.add(box(5.6, .5, 5.6), trimM, 0, 18.9, 0);
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) B.add(cyl(.28, .32, 3, 12), trimM, x, 20.6, z);
  B.add(cyl(.1, 3.7, 4, 4), roofM, 0, 24.1, 0, 0, Math.PI / 4); B.add(cyl(.05, .1, 2.6, 8), steel, 0, 27, 0); B.add(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-1.3, 0); s.lineTo(-1.3, 3); s.absarc(0, 3, 1.3, Math.PI, 0, true); s.lineTo(1.3, 0); return s; })(), { depth: .1, bevelEnabled: false }), door, 0, 0, -3.1);
  for (let f = 0; f < 3; f++) B.add(box(1, 1.7, .1), winM, 0, 6.4 + f * 2.3, -3.02, 0, 0, 0, false);
  B.at();
  const clockM = new THREE.MeshStandardMaterial({ map: tex(256, 256, g => { g.fillStyle = '#f4eeda'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.lineWidth = 8; g.strokeStyle = '#2b2b2b'; g.stroke(); g.translate(128, 128); g.fillStyle = '#222'; for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * 6.283); g.fillRect(-(i % 5 ? 1 : 4), -112, i % 5 ? 2 : 8, i % 5 ? 8 : 22); g.restore(); } }), emissive: '#ffe9b8', emissiveIntensity: 0, roughness: .5 }); W.winMats.push(clockM); clockM.emissiveMap = clockM.map; clockM.userData.k = .5;
  const face = new THREE.Group(); face.position.set(0, 16.3, tw[1] - 2.46); face.rotation.y = Math.PI; scene.add(face);
  mesh(new THREE.CircleGeometry(1.9, 48), clockM, null, null, face); const hh = mesh(box(.18, 1.1, .05), dark, [0, 0, .05], null, face), mh = mesh(box(.1, 1.6, .05), dark, [0, 0, .09], null, face); hh.geometry.translate(0, .45, 0); mh.geometry.translate(0, .7, 0);
  W.movers.push(t => { mh.rotation.z = -t * .1; hh.rotation.z = -t * .1 / 12 - .9; });

  // 摩天輪
  const fw = new THREE.Group(); fw.position.set(31, 14.5, 72); scene.add(fw); const white = mat('#eef0ee', { metalness: .3, roughness: .45 }), spin = new THREE.Group(); fw.add(spin);
  for (const z of [-1.1, 1.1]) { mesh(new THREE.TorusGeometry(12, .16, 8, 72), white, [0, 0, z], null, spin); mesh(new THREE.TorusGeometry(9.4, .09, 6, 60), white, [0, 0, z], null, spin); for (const s of [-1, 1]) mesh(cyl(.22, .3, 16, 10), white, [s * 3.3, -7, z * 1.5], [0, 0, s * .43], fw); }
  const sp = new Batch(); for (let i = 0; i < 12; i++) for (const z of [-1.1, 1.1]) { const a = i / 12 * 6.283; sp.add(cyl(.05, .05, 12, 5), white, Math.cos(a) * 6, Math.sin(a) * 6, z, 0, 0, a - Math.PI / 2); } sp.add(cyl(.7, .7, 3.4, 20), dark, 0, 0, 0, Math.PI / 2); sp.build(spin);
  const cabs = [], cc = ['#c2452f', '#e2a72e', '#2f7a78', '#eef0ee'], bulb = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf80', emissiveIntensity: 0 }); W.lampMats.push(bulb);
  for (let i = 0; i < 12; i++) { const c = new THREE.Group(); spin.add(c); mesh(box(1.5, .9, 1.5, .2), mat(cc[i % 4], { roughness: .4 }), [0, -1.5, 0], null, c); mesh(cyl(.3, 1, .4, 12), mat(cc[i % 4], { roughness: .4 }), [0, -.3, 0], null, c); for (const x of [-.6, .6]) mesh(cyl(.04, .04, 1, 6), white, [x, -.75, .6], null, c); const a = i / 12 * 6.283; c.position.set(Math.cos(a) * 12, Math.sin(a) * 12, 0); cabs.push(c); const b = mesh(sph(.17, 8, 6), bulb, [Math.cos(a + .26) * 12, Math.sin(a + .26) * 12, -1.3], null, spin); b.castShadow = false; }
  W.movers.push(t => { spin.rotation.z = t * .12; cabs.forEach(c => c.rotation.z = -t * .12); });

  // 電車
  const tram = new THREE.Group(); tram.position.z = 36.05; scene.add(tram); const cream = mat('#efe5c9', { roughness: .4 }), green = mat('#1f5a4e', { roughness: .35 }), glassD = new THREE.MeshStandardMaterial({ color: '#30444d', roughness: .12, metalness: .3, emissive: '#ffd595', emissiveIntensity: 0 }); W.winMats.push(glassD);
  const TB = new Batch(); for (const o of [-4.3, 4.3]) { TB.at(o, 0, 0); TB.add(box(8, 1.25, 2.3, .16), green, 0, 1.15, 0); TB.add(box(8, 1.5, 2.26, .16), cream, 0, 2.35, 0); TB.add(box(7.7, .3, 2, .12), mat('#c9ccc8'), 0, 3.2, 0); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) TB.add(box(.96, .86, .04), glassD, -3 + i * 1.2, 2.4, s * 1.14); for (const x of [-2.6, -1.7, 1.7, 2.6]) for (const s of [-1, 1]) TB.add(cyl(.38, .38, .14, 18), dark, x, .42, s * .8, Math.PI / 2); TB.add(box(6.5, .35, 1.6), dark, 0, .55, 0); }
  TB.at(); TB.add(box(.7, 1.9, 1.7), dark, 0, 1.8, 0); for (const s of [-1, 1]) { TB.add(box(.05, .9, 1.7), glassD, s * 8.32, 2.4, 0); TB.add(sph(.16, 12, 8), bulb, s * 8.32, 1.1, .6); TB.add(sph(.16, 12, 8), bulb, s * 8.32, 1.1, -.6); }
  TB.add(cyl(.03, .03, 1.6, 6), steel, 2, 4, 0, 0, 0, .5); TB.build(tram);
  W.tram = tram; W.tramHold = 0; let tp = 0, tl = 0;
  W.movers.push(t => { const dt = Math.min(5, Math.max(0, t - tl)); tl = t; if (W.tramHold > 0) { W.tramHold -= dt; } else tp += dt * 8; const L = 170, p = tp % (2 * L), x = p < L ? p - 85 : 85 - (p - L); W.tramV = p < L ? 1 : -1; tram.position.x = x + 14; });
  W.tramCall = () => { tp = 48; };
  hot(tram, '老街電車：點一下按鈴', () => { app.sfx && app.sfx('bell'); app.toast && app.toast('叮叮！電車時速約 29 公里。用 1/500 秒可以凍結它，1/15 秒以下會拖出流動感。'); });
  for (let x = -90; x <= 90; x += 20) B.add(cyl(.09, .12, 6, 8), dark, x, 3, 33); B.add(box(190, .03, .03), dark, 0, 5, 36); for (let x = -90; x <= 90; x += 20) B.add(box(.05, .05, 3.2), dark, x, 5.3, 34.5);

  // 噴泉（水珠依拋物線運動，適合試高速與慢速快門）
  const fo = new THREE.Group(); fo.position.set(-8.5, 0, 26); scene.add(fo); const FB = new Batch();
  FB.add(cyl(3.1, 3.3, .7, 40), stone, 0, .35, 0); FB.add(cyl(.35, .5, 1.6, 16), stone, 0, 1.1, 0); FB.add(cyl(1.4, .5, .4, 32), stone, 0, 2, 0); FB.build(fo);
  const waterM = new THREE.MeshStandardMaterial({ color: '#7fb4c4', roughness: .06, metalness: .2, transparent: true, opacity: .85 }); mesh(cyl(2.8, 2.8, .05, 40), waterM, [0, .71, 0], null, fo).castShadow = false; mesh(cyl(1.25, 1.25, .04, 28), waterM, [0, 2.2, 0], null, fo).castShadow = false;
  const nd = app.lite ? 160 : 300, drops = new THREE.InstancedMesh(sph(.038, 6, 5), new THREE.MeshStandardMaterial({ color: '#f2fbff', roughness: .1, emissive: '#bfe3ee', emissiveIntensity: .35 }), nd), O = new THREE.Object3D(), seeds = Array.from({ length: nd }, () => [rnd(6.283), rnd(.55, 1), rnd()]);
  drops.frustumCulled = false; fo.add(drops);
  W.movers.push(t => { for (let i = 0; i < nd; i++) { const [a, v, o] = seeds[i], u = i % 3 === 0, vy = u ? 6.4 : 3.2, vh = u ? .45 * v : 1.6 * v, y0 = 2.25, life = (vy + Math.sqrt(vy * vy + 19.6 * (y0 - .7))) / 9.8, q = ((t / life + o) % 1) * life; O.position.set(Math.cos(a) * vh * q, y0 + vy * q - 4.9 * q * q, Math.sin(a) * vh * q); O.scale.setScalar(1); O.updateMatrix(); drops.setMatrixAt(i, O.matrix); } drops.instanceMatrix.needsUpdate = true; });

  // 樹木
  const bark = mat('#6b4e38', { roughness: 1 }), leaf = ['#5f8147', '#6f9150', '#4f7340', '#88a052'].map(c => mat(c, { roughness: .95, flatShading: true }));
  function tree(x, z, s = 1) { B.at(x, 0, z, rnd(6)); B.add(cyl(.14 * s, .24 * s, 2.6 * s, 8), bark, 0, 1.3 * s, 0); const n = 5; for (let i = 0; i < n; i++) { const g = new THREE.IcosahedronGeometry(rnd(.95, 1.5) * s, 1), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const q = 1 + .14 * Math.sin(p.getX(j) * 7 + p.getY(j) * 9 + p.getZ(j) * 8); p.setXYZ(j, p.getX(j) * q, p.getY(j) * q * .85, p.getZ(j) * q); } g.computeVertexNormals(); const a = i / n * 6.283; B.add(g, pick(leaf), Math.cos(a) * .8 * s * (i ? 1 : 0), (3 + rnd(1.2)) * s, Math.sin(a) * .8 * s * (i ? 1 : 0)); } B.at(); }
  for (let i = 0; i < 46; i++) { const a = rnd(2.75, 6.7), r = rnd(37, 66); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (z < 24 && !(Math.abs(x) < 17 && z > -42)) tree(x, z, rnd(.9, 1.7)); }
  for (const x of [-26, -20, 20, 26]) tree(x, 29.4, .85); for (let i = 0; i < 12; i++) tree(rnd(-70, 70), rnd(58, 95) + (i % 2) * 4, rnd(1.2, 1.9));

  // 路燈與串燈
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff2d2', emissive: '#ffc777', emissiveIntensity: .15 }); W.lampMats.push(lampM);
  const glow = (x, y, z, s) => { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: '#ffc06a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); g.position.set(x, y, z); g.scale.setScalar(s); g.visible = false; scene.add(g); W.glows.push(g); };
  const lamp = (x, z) => { B.add(cyl(.06, .1, 3.8, 10), dark, x, 1.9, z); B.add(cyl(.2, .26, .3, 10), dark, x, .15, z); B.add(sph(.24, 16, 12), lampM, x, 3.95, z); B.add(cyl(.05, .3, .16, 12), dark, x, 4.22, z); glow(x, 3.95, z, 2.6); };
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + .22; const x = Math.cos(a) * 29.4, z = Math.sin(a) * 29.4; if (!(Math.abs(x) < 5 && z > 0) && ![[25, 8, 10], [-24, 8, 8.5], [22, -14, 8], [-22, -14, 8], [0, -28, 15], [18.6, 24.2, 4]].some(p => Math.hypot(x - p[0], z - p[1]) < p[2])) lamp(x, z); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) lamp(s * 3.2, 46 + i * 8);
  const cols = ['#ffcf80', '#ff8f6a', '#8fe0d0', '#ffe7a8'].map(c => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0 }); W.lampMats.push(m); return m; });
  for (let j = 0; j < 5; j++) for (let i = 0; i <= 12; i++) { const u = i / 12, x = lerp(-3.9, 3.9, u), y = 6.6 - Math.sin(u * Math.PI) * 1.1, z = 45 + j * 5.5; B.add(sph(.11, 8, 6), cols[(i + j) % 4], x, y, z); if (i) B.add(box(.68, .02, .02), dark, x - .325, y + .13 - Math.cos(u * 3.14) * 0, z, 0, 0, -Math.cos((u - .04) * Math.PI) * .42); }
  // 燈籠
  const lan = new THREE.MeshStandardMaterial({ color: '#c93a28', emissive: '#ff4a22', emissiveIntensity: .1, roughness: .7 }); lan.userData.k = .6; W.winMats.push(lan);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const g = sph(.3, 14, 10); g.scale(1, .85, 1); B.add(g, lan, s * (5 + i * 5.7), 3, 42.4); }

  // 遠山與熱氣球
  const hillM = [mat('#7b9a78', { roughness: 1 }), mat('#8aa7a0', { roughness: 1 }), mat('#9fb6b8', { roughness: 1 })];
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 190 + (i % 3) * 38, g = new THREE.ConeGeometry(rnd(45, 75), rnd(22, 44) + (i % 3) * 14, 9, 3), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + Math.sin(p.getZ(j) * .13 + p.getY(j) * .2 + i) * 5); g.computeVertexNormals(); B.add(g, hillM[i % 3], Math.cos(a) * r, 6, Math.sin(a) * r, 0, i); }
  B.build(scene);
  const balloon = (c1, c2, x, y, z, ph) => { const g = new THREE.Group(); scene.add(g); const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; pts.push(new THREE.Vector2(Math.max(.02, Math.sin(a) * 3.4 * (a > 1.9 ? 1 - (a - 1.9) * .18 : 1)), Math.cos(a) * (a > 1.57 ? 4.6 : 3.5))); }
    mesh(new THREE.LatheGeometry(pts.reverse(), 24), new THREE.MeshStandardMaterial({ roughness: .7, map: tex(256, 4, (q, w) => { for (let i = 0; i < 12; i++) { q.fillStyle = i % 2 ? c1 : c2; q.fillRect(i * w / 12, 0, w / 12 + 1, 4); } }) }), null, null, g); mesh(box(1.1, .9, 1.1, .1), mat('#7a5633'), [0, -6, 0], null, g); for (const a of [-.45, .45]) for (const b of [-.45, .45]) mesh(cyl(.02, .02, 1.6, 4), dark, [a, -4.9, b], null, g); W.movers.push(t => g.position.set(x + Math.sin(t * .05 + ph) * 7, y + Math.sin(t * .17 + ph) * 1.6, z)); };
  balloon('#d8583a', '#f3e6c4', -30, 30, 96, 0); balloon('#2f7a78', '#e9b23e', 16, 38, 120, 2); balloon('#3c5a8a', '#efe5c9', -58, 27, 40, 4);
  W.update = t => { sky.material.uniforms.t.value = t; for (const m of W.movers) m(t); };
  W.sun = sun; W.sky = sky; W.PRE = PRE;
  return W;
}
