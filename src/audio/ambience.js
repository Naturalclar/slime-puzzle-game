import { A, PENTA, ROOTS, mood, crawl, crawlG, waterG, now, kal } from './synth.js';

let nextNote = 0;

/* 毎フレーム: 這う音・水音・まばらな旋律 */
export function tickAmbience(sim) {
  if (!A.ctx) return;
  const t = now(),
    C = sim.core,
    sp = C.ground ? Math.min(1, Math.abs(C.vx) / 230) : 0;
  crawlG.gain.setTargetAtTime(sp * 0.055 * (0.6 + 0.4 * Math.sin(t * 17)), t, 0.05);
  crawl.frequency.setTargetAtTime(330 + 220 * Math.sin(t * 9) + sp * 160, t, 0.04);
  let w = 0,
    k = 0;
  for (let i = 0; i < sim.n; i += 9)
    if (sim.type[i]) {
      w += Math.min(400, Math.hypot(sim.vx[i], sim.vy[i]));
      k++;
    }
  waterG.gain.setTargetAtTime(k ? Math.min(0.1, w * 0.0000125 * 2) : 0, t, 0.25);
  if (t > nextNote) {
    nextNote = t + 1.1 + Math.random() * 3.6;
    const n = Math.random() < 0.8 ? 1 : 2;
    for (let i = 0; i < n; i++)
      kal(
        ROOTS[mood] * (Math.random() < 0.3 ? 1 : 2) * Math.pow(2, PENTA[(Math.random() * 8) | 0] / 12),
        0.03 + Math.random() * 0.025,
        i * 0.28,
      );
  }
}
