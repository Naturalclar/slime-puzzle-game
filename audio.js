/* ぬるり — 音。すべてその場で合成する（録音素材なし） */
(function (root) {
'use strict';
const A = { on: true, ctx: null };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const ROOTS = [196, 174.6, 146.8, 207.7];
let master, wet, dry, amb, padG, noiseBuf, mood = 0, nextNote = 0, last = {}, crawl, crawlG, waterG, pads = [];
const now = () => A.ctx.currentTime;
A.start = function () {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
  const C = root.AudioContext || root.webkitAudioContext; if (!C) return; const c = A.ctx = new C();
  master = c.createGain(); master.gain.value = A.on ? .8 : 0; const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -16; cmp.ratio.value = 3.5; master.connect(cmp).connect(c.destination);
  const len = c.sampleRate * 3.4 | 0, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len, k = .55 * Math.pow(1 - t, 1.5) + .04; lp += (Math.random() * 2 - 1 - lp) * k; d[i] = lp * Math.pow(1 - t, 2.7) * (i < 900 ? i / 900 : 1); } }
  const cv = c.createConvolver(); cv.buffer = ir; wet = c.createGain(); wet.gain.value = 1.5; wet.connect(cv).connect(master); dry = c.createGain(); dry.connect(master);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || .7; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g); s.start(0, Math.random()); return { g, b }; };
  const am = loop('lowpass', 260); am.g.gain.value = .055; am.g.connect(dry); const cr = loop('bandpass', 420, 3.2); crawl = cr.b; crawlG = cr.g; crawlG.connect(dry); crawlG.connect(wet); const wt = loop('bandpass', 900, .6); waterG = wt.g; waterG.connect(dry); waterG.connect(wet);
  padG = c.createGain(); padG.gain.value = .0; const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 520; padG.connect(pf); pf.connect(dry); pf.connect(wet); pads = [0, 7, 12, 16].map((n, i) => { const o = c.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.detune.value = (i - 1.5) * 5; const g = c.createGain(); g.gain.value = .11 / (1 + i * .5); o.connect(g).connect(padG); o.start(); o._n = n; return o; }); A.mood(mood); padG.gain.linearRampToValueAtTime(.5, now() + 5);
};
A.mood = function (m) { mood = m; if (!A.ctx) return; for (const o of pads) o.frequency.setTargetAtTime(ROOTS[m] / 2 * Math.pow(2, (o._n - (m === 2 && o._n === 16 ? 1 : 0)) / 12), now(), 1.6); };
A.toggle = function (v) { A.on = v === undefined ? !A.on : v; if (A.ctx) master.gain.setTargetAtTime(A.on ? .8 : 0, now(), .05); return A.on; };
function tone(o) { const c = A.ctx, t = now() + (o.at || 0), g = c.createGain(), s = c.createOscillator(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || o.d)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || .006)); g.gain.exponentialRampToValueAtTime(.0001, t + o.d); s.connect(g); if (o.pan !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, o.pan)); g.connect(p); g._o = p; } const out = g._o || g; if (o.dry !== 0) { const d = c.createGain(); d.gain.value = o.dry === undefined ? 1 : o.dry; out.connect(d).connect(dry); } if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; out.connect(w).connect(wet); } s.start(t); s.stop(t + o.d + .05); }
function hiss(o) { const c = A.ctx, t = now() + (o.at || 0), s = c.createBufferSource(); s.buffer = noiseBuf; const b = c.createBiquadFilter(); b.type = o.type || 'bandpass'; b.Q.value = o.q || 1; b.frequency.setValueAtTime(o.f, t); if (o.f2) b.frequency.exponentialRampToValueAtTime(o.f2, t + o.d); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || .005)); g.gain.exponentialRampToValueAtTime(.0001, t + o.d); s.connect(b).connect(g); g.connect(dry); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w).connect(wet); } s.start(t, Math.random()); s.stop(t + o.d + .05); }
const kal = (f, v, at) => { tone({ f, d: 1.5, v, at, wet: .55, dry: .5, a: .004 }); tone({ f: f * 3.01, d: .22, v: v * .28, at, wet: .3, dry: .5 }); };
A.kal = kal;
const lim = (k, dt) => { const t = now(); if (last[k] && t - last[k] < dt) return true; last[k] = t; };
A.play = function (e) {
  if (!A.ctx || !A.on) return; const r = .94 + Math.random() * .12, pan = e.x === undefined ? 0 : (e.x - 640) / 900, big = Math.max(.6, Math.min(1.6, Math.sqrt((e.n || 240) / 240)));
  switch (e.t) {
    case 'jump': tone({ f: 170 * r / big, f2: 430 * r / big, ft: .12, d: .20, v: .22, wet: .12, pan }); tone({ f: 340 * r / big, f2: 760 * r, ft: .09, d: .11, v: .07, pan }); hiss({ f: 700, f2: 1800, d: .08, v: .10, q: 2 }); break;
    case 'land': { if (lim('land', .1)) break; const v = Math.min(1, Math.abs(e.v) / 520); tone({ f: 190 * r / big, f2: 62, ft: .12, d: .22, v: .30 * v, wet: .10, pan }); hiss({ f: 520, f2: 180, d: .15, v: .34 * v, q: 1.4, wet: .1 }); tone({ f: 300 * r, f2: 520, ft: .07, d: .10, v: .05 * v, at: .07 }); break; }
    case 'melt': tone({ f: 420 * r, f2: 130, ft: .34, d: .42, v: .15, wet: .2, pan }); for (let i = 0; i < 5; i++) tone({ f: (500 - i * 60) * r, f2: 780 - i * 60, ft: .05, d: .07, v: .06, at: .05 + i * .06 }); break;
    case 'gel': tone({ f: 150 * r, f2: 380, ft: .16, d: .24, v: .15, wet: .15, pan }); tone({ f: 380, f2: 330, d: .16, v: .06, at: .14 }); break;
    case 'spit': tone({ f: 620 * r, f2: 180, ft: .10, d: .14, v: .22, wet: .12, pan }); hiss({ f: 1500, f2: 500, d: .10, v: .22, q: 1.6 }); break;
    case 'nospit': tone({ f: 200, f2: 150, d: .12, v: .14 }); break;
    case 'absorb': for (let i = 0; i < 4; i++) tone({ f: 240 * Math.pow(1.26, i) * r, f2: 420 * Math.pow(1.26, i), ft: .06, d: .10, v: .13, at: i * .055, wet: .2, pan }); break;
    case 'plateOn': tone({ f: 96, f2: 64, d: .30, v: .42, wet: .3, pan }); hiss({ f: 260, d: .12, v: .4, q: .8, wet: .3 }); kal(ROOTS[mood] * 2, .13, .10); kal(ROOTS[mood] * 3, .11, .22); break;
    case 'plateOff': tone({ f: 130, f2: 90, d: .20, v: .18, wet: .2, pan }); break;
    case 'gate': hiss({ type: 'lowpass', f: 190, f2: 120, d: 1.1, v: .55, a: .08, wet: .3 }); tone({ f: 58, f2: 46, d: 1.0, v: .22, a: .1 }); break;
    case 'drain': kal(ROOTS[mood] * 2, .12); kal(ROOTS[mood] * 2.5, .10, .09); break;
    case 'steam': if (lim('steam', .06)) break; hiss({ type: 'highpass', f: 2600 + Math.random() * 1500, d: .22 + Math.random() * .15, v: .055, a: .02 }); break;
    case 'tick': tone({ f: 300 + 240 * e.k, f2: 190 + 200 * e.k, ft: .03, d: .07, v: .16, wet: .25, pan }); hiss({ f: 900, d: .03, v: .16, q: 2 }); break;
    case 'deliver': if (lim('del', .045)) break; { const k = Math.floor(e.k * 9); tone({ f: ROOTS[mood] * 2 * Math.pow(2, PENTA[Math.min(9, k)] / 12), d: .34, v: .085, wet: .4, dry: .5 }); } break;
    case 'drip': if (lim('drip', .25)) break; { const f = 1100 + Math.random() * 900; tone({ f, f2: f * 1.55, ft: .035, d: .09, v: .035, dry: .35, wet: .8, pan }); } break;
    case 'clear': [0, 4, 7, 12, 16, 19].forEach((n, i) => kal(ROOTS[mood] * 2 * Math.pow(2, n / 12), .15, i * .11)); break;
    case 'leaf': kal(ROOTS[mood] * 2 * Math.pow(2, PENTA[2 + e.i * 2] / 12), .18); break;
    case 'fail': tone({ f: 260, f2: 90, ft: .5, d: .6, v: .16, wet: .3 }); break;
    case 'ui': tone({ f: 420 * r, f2: 560, ft: .04, d: .08, v: .10, wet: .1 }); break;
  }
};
/* 毎フレーム: 這う音・水音・まばらな旋律 */
A.frame = function (sim) {
  if (!A.ctx) return; const t = now(), C = sim.core, sp = C.ground ? Math.min(1, Math.abs(C.vx) / 230) : 0; crawlG.gain.setTargetAtTime(sp * .055 * (.6 + .4 * Math.sin(t * 17)), t, .05); crawl.frequency.setTargetAtTime(330 + 220 * Math.sin(t * 9) + sp * 160, t, .04);
  let w = 0, k = 0; for (let i = 0; i < sim.n; i += 9) if (sim.type[i]) { w += Math.min(400, Math.hypot(sim.vx[i], sim.vy[i])); k++; } waterG.gain.setTargetAtTime(k ? Math.min(.10, w * .0000125 * 2) : 0, t, .25);
  if (t > nextNote) { nextNote = t + 1.1 + Math.random() * 3.6; const n = Math.random() < .8 ? 1 : 2; for (let i = 0; i < n; i++) kal(ROOTS[mood] * (Math.random() < .3 ? 1 : 2) * Math.pow(2, PENTA[Math.random() * 8 | 0] / 12), .030 + Math.random() * .025, i * .28); }
};
root.NURURI.Audio = A;
})(self);
