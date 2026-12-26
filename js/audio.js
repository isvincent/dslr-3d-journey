// Tone.js 音效與背景音樂、Web Speech 語音導覽
import { app, clamp } from './kit.js';

export const audio = { on: true, music: true, voice: true, rate: 1, voiceURI: '' };
let Tn, bus, mus, N = {}, ready = false, loading = null;
export function loadTone() {
  return loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/tone/Tone.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
}
export async function startAudio() {
  if (ready) return; try { await loadTone(); Tn = window.Tone; await Tn.start(); } catch { return; } if (ready) return; ready = true;
  const T = Tn; bus = new T.Gain(.8).toDestination(); const rev = new T.Reverb({ decay: 2.2, wet: .25 }).connect(bus); mus = new T.Gain(.16).connect(rev);
  N.slap = new T.MembraneSynth({ pitchDecay: .018, octaves: 3, envelope: { attack: .001, decay: .09, sustain: 0, release: .02 }, volume: -7 }).connect(bus);
  const hp = new T.Filter(2600, 'bandpass').connect(bus); N.click = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: .001, decay: .03, sustain: 0, release: .01 }, volume: -8 }).connect(hp);
  const lp = new T.Filter(900, 'bandpass').connect(bus); N.whir = new T.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: .02, decay: .16, sustain: 0, release: .05 }, volume: -16 }).connect(lp);
  N.beep = new T.Synth({ oscillator: { type: 'sine' }, envelope: { attack: .002, decay: .07, sustain: 0, release: .02 }, volume: -19 }).connect(bus);
  N.bell = new T.MetalSynth({ envelope: { attack: .001, decay: .9, release: .3 }, harmonicity: 5.1, modulationIndex: 14, resonance: 3200, octaves: 1.1, volume: -26 }).connect(rev);
  // 緩慢的背景和弦與稀疏的撥音
  const pad = new T.PolySynth(T.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 2.4, decay: 1, sustain: .5, release: 4 }, volume: -14 }).connect(mus), pl = new T.PluckSynth({ attackNoise: .5, dampening: 3200, resonance: .93, volume: -4 }).connect(mus);
  const ch = [['D3', 'A3', 'C4', 'F#4'], ['B2', 'F#3', 'A3', 'D4'], ['G2', 'D3', 'B3', 'F#4'], ['A2', 'E3', 'B3', 'C#4']], sc = ['D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5']; let i = 0;
  new T.Loop(t => { pad.triggerAttackRelease(ch[i++ % 4], '1m', t, .5); }, '1m').start(0); new T.Loop(t => { if (Math.random() < .4) pl.triggerAttack(sc[Math.floor(Math.random() * 7)], t); }, '4n').start('1m');
  T.getTransport().bpm.value = 58; T.getTransport().start(); mix();
}
export function mix(duck = speaking) { if (!ready) return; bus.gain.rampTo(audio.on ? .8 : 0, .1); mus.gain.rampTo(audio.music && audio.on ? (duck ? .05 : .16) : 0, .6); }
let last = 0;
app.sfx = n => {
  if (!ready || !audio.on) return; const t = Math.max(Tn.now() + .005, last + .004); last = t; try {
    if (n === 'mirrorUp') { N.slap.triggerAttackRelease('A2', .05, t); N.click.triggerAttackRelease(.03, t); } else if (n === 'mirrorDown') { N.slap.triggerAttackRelease('E2', .06, t); N.click.triggerAttackRelease(.03, t + .008); N.whir.triggerAttackRelease(.18, t + .03); } else if (n === 'curtain') { N.click.triggerAttackRelease(.02, t); N.slap.triggerAttackRelease('D3', .02, t, .35); } else if (n === 'focus') N.whir.triggerAttackRelease(.2, t); else if (n === 'beep') { N.beep.triggerAttackRelease('E6', .05, t); N.beep.triggerAttackRelease('E6', .05, t + .11); } else if (n === 'dial') N.click.triggerAttackRelease(.012, t, .35); else if (n === 'bell') { N.bell.triggerAttackRelease('C5', .5, t); N.bell.triggerAttackRelease('C5', .5, t + .28); } else if (n === 'ok') ['D5', 'F#5', 'A5'].forEach((k, j) => N.beep.triggerAttackRelease(k, .1, t + j * .1));
  } catch { /* 音效重疊時略過 */ }
};

/* ---------- 語音 ---------- */
const syn = window.speechSynthesis; let speaking = false, job = 0, timer = 0, keep = null;
export const voices = () => (syn ? syn.getVoices() : []).filter(v => /^(zh|cmn|yue)/i.test(v.lang)).sort((a, b) => rank(b) - rank(a));
const rank = v => (/TW|Hant/i.test(v.lang) ? 10 : /CN|Hans/i.test(v.lang) ? 4 : 1) + (/natural|online|neural|premium|enhanced|Google/i.test(v.name) ? 3 : 0);
// 把符號轉成自然的唸法
export const spoken = s => s.replace(/f\/(\d+(\.\d+)?)/g, 'F $1').replace(/1\/(\d+)\s*秒/g, '$1分之1秒').replace(/ISO/g, 'I S O').replace(/JPEG/g, 'J peg').replace(/RAW/g, 'raw').replace(/\bAv\b/g, 'A V').replace(/\bTv\b/g, 'T V').replace(/(\d)\s*到\s*(\d)/g, '$1到$2').replace(/2400 萬/g, '兩千四百萬').replace(/(\d)\s*K\b/g, '$1 K').replace(/、/g, '，');
export const split = s => (s.match(/[^。？！]+[。？！]?/g) || [s]).map(a => a.trim()).filter(Boolean);
export function stopSpeak() { job++; clearTimeout(timer); if (syn) syn.cancel(); if (speaking) { speaking = false; mix(); } }
// 逐句唸出；沒有中文語音時，改用計時方式推進字幕
export function speak(text, { onLine, onEnd, from = 0 } = {}) {
  stopSpeak(); const id = ++job, L = split(text); let i = from; speaking = true; mix();
  const next = () => {
    if (id !== job) return; if (i >= L.length) { speaking = false; mix(); timer = setTimeout(() => id === job && onEnd && onEnd(), 700); return; }
    const s = L[i]; onLine && onLine(s, i); let done = false, started = false; const fin = () => { if (done || id !== job) return; done = true; clearTimeout(timer); i++; timer = setTimeout(next, 120); }, est = Math.max(1800, s.length * 235 / audio.rate), silent = () => { clearTimeout(timer); timer = setTimeout(fin, est); };
    const v = voices(); if (!syn || !audio.voice || !audio.on || !v.length) return silent();
    const u = keep = new SpeechSynthesisUtterance(spoken(s)), vo = v.find(a => a.voiceURI === audio.voiceURI) || v[0]; u.voice = vo; u.lang = vo.lang; u.rate = audio.rate; u.onstart = () => { started = true; clearTimeout(timer); timer = setTimeout(fin, est * 2.6 + 4000); }; u.onend = fin; u.onerror = e => { if (id !== job || done) return; if (e.error !== 'canceled' && e.error !== 'interrupted') silent(); };
    timer = setTimeout(() => { if (!started && !done && id === job) { done = true; syn.cancel(); done = false; u.onend = u.onerror = null; silent(); } }, 3500); syn.resume(); syn.speak(u);
  };
  timer = setTimeout(next, 60);
}
