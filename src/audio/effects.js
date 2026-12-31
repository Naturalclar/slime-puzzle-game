/* 出来事 e.t ごとの効果音 */
import { A, PENTA, ROOTS, mood, tone, hiss, kal, lim } from './synth.js';

export function play(e) {
  if (!A.ctx || !A.on) return;
  const r = 0.94 + Math.random() * 0.12,
    pan = e.x === undefined ? 0 : (e.x - 640) / 900,
    big = Math.max(0.6, Math.min(1.6, Math.sqrt((e.n || 240) / 240)));
  switch (e.t) {
    case 'jump':
      tone({ f: (170 * r) / big, f2: (430 * r) / big, ft: 0.12, d: 0.2, v: 0.22, wet: 0.12, pan });
      tone({ f: (340 * r) / big, f2: 760 * r, ft: 0.09, d: 0.11, v: 0.07, pan });
      hiss({ f: 700, f2: 1800, d: 0.08, v: 0.1, q: 2 });
      break;
    case 'land': {
      if (lim('land', 0.1)) break;
      const v = Math.min(1, Math.abs(e.v) / 520);
      tone({ f: (190 * r) / big, f2: 62, ft: 0.12, d: 0.22, v: 0.3 * v, wet: 0.1, pan });
      hiss({ f: 520, f2: 180, d: 0.15, v: 0.34 * v, q: 1.4, wet: 0.1 });
      tone({ f: 300 * r, f2: 520, ft: 0.07, d: 0.1, v: 0.05 * v, at: 0.07 });
      break;
    }
    case 'melt':
      tone({ f: 420 * r, f2: 130, ft: 0.34, d: 0.42, v: 0.15, wet: 0.2, pan });
      for (let i = 0; i < 5; i++)
        tone({ f: (500 - i * 60) * r, f2: 780 - i * 60, ft: 0.05, d: 0.07, v: 0.06, at: 0.05 + i * 0.06 });
      break;
    case 'gel':
      tone({ f: 150 * r, f2: 380, ft: 0.16, d: 0.24, v: 0.15, wet: 0.15, pan });
      tone({ f: 380, f2: 330, d: 0.16, v: 0.06, at: 0.14 });
      break;
    case 'spit':
      tone({ f: 620 * r, f2: 180, ft: 0.1, d: 0.14, v: 0.22, wet: 0.12, pan });
      hiss({ f: 1500, f2: 500, d: 0.1, v: 0.22, q: 1.6 });
      break;
    case 'nospit':
      tone({ f: 200, f2: 150, d: 0.12, v: 0.14 });
      break;
    case 'absorb':
      for (let i = 0; i < 4; i++)
        tone({
          f: 240 * Math.pow(1.26, i) * r,
          f2: 420 * Math.pow(1.26, i),
          ft: 0.06,
          d: 0.1,
          v: 0.13,
          at: i * 0.055,
          wet: 0.2,
          pan,
        });
      break;
    case 'plateOn':
      tone({ f: 96, f2: 64, d: 0.3, v: 0.42, wet: 0.3, pan });
      hiss({ f: 260, d: 0.12, v: 0.4, q: 0.8, wet: 0.3 });
      kal(ROOTS[mood] * 2, 0.13, 0.1);
      kal(ROOTS[mood] * 3, 0.11, 0.22);
      break;
    case 'plateOff':
      tone({ f: 130, f2: 90, d: 0.2, v: 0.18, wet: 0.2, pan });
      break;
    case 'gate':
      hiss({ type: 'lowpass', f: 190, f2: 120, d: 1.1, v: 0.55, a: 0.08, wet: 0.3 });
      tone({ f: 58, f2: 46, d: 1.0, v: 0.22, a: 0.1 });
      break;
    case 'drain':
      kal(ROOTS[mood] * 2, 0.12);
      kal(ROOTS[mood] * 2.5, 0.1, 0.09);
      break;
    case 'steam':
      if (lim('steam', 0.06)) break;
      hiss({ type: 'highpass', f: 2600 + Math.random() * 1500, d: 0.22 + Math.random() * 0.15, v: 0.055, a: 0.02 });
      break;
    case 'tick':
      tone({ f: 300 + 240 * e.k, f2: 190 + 200 * e.k, ft: 0.03, d: 0.07, v: 0.16, wet: 0.25, pan });
      hiss({ f: 900, d: 0.03, v: 0.16, q: 2 });
      break;
    case 'deliver':
      if (lim('del', 0.045)) break;
      {
        const k = Math.floor(e.k * 9);
        tone({ f: ROOTS[mood] * 2 * Math.pow(2, PENTA[Math.min(9, k)] / 12), d: 0.34, v: 0.085, wet: 0.4, dry: 0.5 });
      }
      break;
    case 'drip':
      if (lim('drip', 0.25)) break;
      {
        const f = 1100 + Math.random() * 900;
        tone({ f, f2: f * 1.55, ft: 0.035, d: 0.09, v: 0.035, dry: 0.35, wet: 0.8, pan });
      }
      break;
    case 'clear':
      [0, 4, 7, 12, 16, 19].forEach((n, i) => kal(ROOTS[mood] * 2 * Math.pow(2, n / 12), 0.15, i * 0.11));
      break;
    case 'leaf':
      kal(ROOTS[mood] * 2 * Math.pow(2, PENTA[2 + e.i * 2] / 12), 0.18);
      break;
    case 'fail':
      tone({ f: 260, f2: 90, ft: 0.5, d: 0.6, v: 0.16, wet: 0.3 });
      break;
    case 'ui':
      tone({ f: 420 * r, f2: 560, ft: 0.04, d: 0.08, v: 0.1, wet: 0.1 });
      break;
  }
}
