/* 音の回路と、音を作る部品。すべてその場で合成する（録音素材なし） */
export const A = { on: true, ctx: null };
export const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export const ROOTS = [196, 174.6, 146.8, 207.7];
export let mood = 0,
  crawl,
  crawlG,
  waterG;
let master,
  wet,
  dry,
  padG,
  noiseBuf,
  pads = [];
const last = {};
export const now = () => A.ctx.currentTime;

/* 最初の操作で呼ぶ。音の回路を組み立てる */
export function start() {
  if (A.ctx) {
    if (A.ctx.state === 'suspended') A.ctx.resume();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  const c = (A.ctx = new C());
  master = c.createGain();
  master.gain.value = A.on ? 0.8 : 0;
  const cmp = c.createDynamicsCompressor();
  cmp.threshold.value = -16;
  cmp.ratio.value = 3.5;
  master.connect(cmp).connect(c.destination);
  const len = (c.sampleRate * 3.4) | 0,
    ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len,
        k = 0.55 * Math.pow(1 - t, 1.5) + 0.04;
      lp += (Math.random() * 2 - 1 - lp) * k;
      d[i] = lp * Math.pow(1 - t, 2.7) * (i < 900 ? i / 900 : 1);
    }
  }
  const cv = c.createConvolver();
  cv.buffer = ir;
  wet = c.createGain();
  wet.gain.value = 1.5;
  wet.connect(cv).connect(master);
  dry = c.createGain();
  dry.connect(master);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => {
    const s = c.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q || 0.7;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(b).connect(g);
    s.start(0, Math.random());
    return { g, b };
  };
  const am = loop('lowpass', 260);
  am.g.gain.value = 0.055;
  am.g.connect(dry);
  const cr = loop('bandpass', 420, 3.2);
  crawl = cr.b;
  crawlG = cr.g;
  crawlG.connect(dry);
  crawlG.connect(wet);
  const wt = loop('bandpass', 900, 0.6);
  waterG = wt.g;
  waterG.connect(dry);
  waterG.connect(wet);
  padG = c.createGain();
  padG.gain.value = 0.0;
  const pf = c.createBiquadFilter();
  pf.type = 'lowpass';
  pf.frequency.value = 520;
  padG.connect(pf);
  pf.connect(dry);
  pf.connect(wet);
  pads = [0, 7, 12, 16].map((n, i) => {
    const o = c.createOscillator();
    o.type = i % 2 ? 'sine' : 'triangle';
    o.detune.value = (i - 1.5) * 5;
    const g = c.createGain();
    g.gain.value = 0.11 / (1 + i * 0.5);
    o.connect(g).connect(padG);
    o.start();
    o._n = n;
    return o;
  });
  setMood(mood);
  padG.gain.linearRampToValueAtTime(0.5, now() + 5);
}

/* ステージの雰囲気に合わせて和音を変える */
export function setMood(m) {
  mood = m;
  if (!A.ctx) return;
  for (const o of pads)
    o.frequency.setTargetAtTime(
      (ROOTS[m] / 2) * Math.pow(2, (o._n - (m === 2 && o._n === 16 ? 1 : 0)) / 12),
      now(),
      1.6,
    );
}

export function toggle(v) {
  A.on = v === undefined ? !A.on : v;
  if (A.ctx) master.gain.setTargetAtTime(A.on ? 0.8 : 0, now(), 0.05);
  return A.on;
}

/* 音程のある音。f→f2 へ ft 秒で滑らせる。v: 音量、d: 長さ、at: 遅らせる秒数 */
export function tone(o) {
  const c = A.ctx,
    t = now() + (o.at || 0),
    g = c.createGain(),
    s = c.createOscillator();
  s.type = o.type || 'sine';
  s.frequency.setValueAtTime(o.f, t);
  if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || o.d));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
  s.connect(g);
  if (o.pan !== undefined && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan));
    g.connect(p);
    g._o = p;
  }
  const out = g._o || g;
  if (o.dry !== 0) {
    const d = c.createGain();
    d.gain.value = o.dry === undefined ? 1 : o.dry;
    out.connect(d).connect(dry);
  }
  if (o.wet) {
    const w = c.createGain();
    w.gain.value = o.wet;
    out.connect(w).connect(wet);
  }
  s.start(t);
  s.stop(t + o.d + 0.05);
}

/* 雑音をフィルターに通した音 */
export function hiss(o) {
  const c = A.ctx,
    t = now() + (o.at || 0),
    s = c.createBufferSource();
  s.buffer = noiseBuf;
  const b = c.createBiquadFilter();
  b.type = o.type || 'bandpass';
  b.Q.value = o.q || 1;
  b.frequency.setValueAtTime(o.f, t);
  if (o.f2) b.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
  s.connect(b).connect(g);
  g.connect(dry);
  if (o.wet) {
    const w = c.createGain();
    w.gain.value = o.wet;
    g.connect(w).connect(wet);
  }
  s.start(t, Math.random());
  s.stop(t + o.d + 0.05);
}

/* カリンバ風の音 */
export const kal = (f, v, at) => {
  tone({ f, d: 1.5, v, at, wet: 0.55, dry: 0.5, a: 0.004 });
  tone({ f: f * 3.01, d: 0.22, v: v * 0.28, at, wet: 0.3, dry: 0.5 });
};

/* 同じ音 k が dt 秒以内に続くとき true */
export const lim = (k, dt) => {
  const t = now();
  if (last[k] && t - last[k] < dt) return true;
  last[k] = t;
};
