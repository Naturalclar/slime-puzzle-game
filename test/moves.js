import { aimSpit } from '../src/sim/aim.js';
import { Sim } from '../src/sim/sim.js';

// 操作の部品。1 回の yield が 1 サブステップ（1/120 秒）
export const I = s => s.input;
export function* wait(s, t) {
  for (let k = 0; k < t * 120; k++) yield;
}
export function* go(s, x, o = {}) {
  let k = 0;
  while (Math.abs(s.core.x - x) > (o.tol || 8) && k++ < 120 * (o.max || 12)) {
    I(s).mx = Math.sign(x - s.core.x) * Math.min(1, Math.abs(x - s.core.x) / 40 + 0.25);
    if (o.jump && k % 50 == 0 && Math.abs(s.core.vx) < 40) I(s).jump = true;
    yield;
  }
  I(s).mx = 0;
  yield* wait(s, 0.25);
}
export function* jumpTo(s, x, o = {}) {
  I(s).mx = Math.sign(x - s.core.x);
  for (let k = 0; k < (o.run || 0) * 120; k++) yield;
  I(s).jump = true;
  yield* wait(s, 0.1);
  let k = 0;
  while (k++ < 200 && !(s.core.ground && k > 20)) {
    I(s).mx = Math.max(-1, Math.min(1, (x - s.core.x) / 30));
    yield;
  }
  I(s).mx = 0;
  yield* wait(s, 0.3);
}
export function* melt(s, t, mx = 0) {
  I(s).melt = true;
  I(s).mx = mx;
  yield* wait(s, t);
  I(s).melt = false;
  I(s).mx = 0;
  yield;
}
export function* spitAt(s, x, y) {
  const a = aimSpit(x - s.core.x, y - s.core.y, s.core.r);
  I(s).spit = { vx: a.vx, vy: a.vy };
  yield* wait(s, 1.2);
}
export function* drain(s) {
  yield* go(s, s.drain.x, { tol: 6 });
  yield* wait(s, 0.5);
  I(s).melt = true;
  let k = 0;
  while (!s.done && k++ < 120 * 8) {
    I(s).mx = Math.abs(s.core.x - s.drain.x) > 16 ? Math.sign(s.drain.x - s.core.x) : 0;
    yield;
  }
  I(s).melt = false;
}

// make の操作で level を遊び、終わったときの Sim を返す。limit: 打ち切りまでの秒数
export function play(level, make, limit) {
  const s = new Sim(level),
    g = make(s);
  let idle = 0;
  for (let k = 0; k < 120 * limit && !s.done && !s.failed; k++) {
    if (g.next().done && ++idle > 120 * 8) break;
    s.step();
  }
  return s;
}
