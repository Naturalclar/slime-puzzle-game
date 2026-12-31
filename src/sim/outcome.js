import { W, H } from './constants.js';

/* 焼け石: ふれた粒を蒸発させ、熱が尽きたら冷める */
export function evaporate(S) {
  const { x, y, vy, type, own } = S;
  for (const h of S.hots)
    if (h.heat > 0)
      for (let i = S.n - 1; i >= 0; i--) {
        if (x[i] < h.x || x[i] > h.x + h.w || y[i] < h.y - 9 || y[i] > h.y + h.h) continue;
        if (type[i]) {
          if (S.rnd() < 0.1) {
            h.heat -= 1 / h.cap;
            S.events.push({ t: 'steam', x: x[i], y: y[i], w: 1 });
            S.remove(i);
          } else vy[i] -= 30 * S.rnd();
        } else if (own[i] && !S.burn && ((S.burn = 30), false)) {
        } else if (((S.burn = own[i] ? 30 : S.burn), S.rnd() < 0.085)) {
          S.events.push({ t: 'steam', x: x[i], y: y[i], w: 0 });
          S.lost++;
          S.remove(i);
        }
        if (h.heat <= 0) {
          h.heat = 0;
          S.events.push({ t: 'cooled', x: h.x + h.w / 2, y: h.y });
          break;
        }
      }
}

/* 器に届いた粒と、画面の外へ出た粒を取り除く */
export function removeGone(S) {
  const { x, y, type } = S,
    D = S.drain;
  for (let i = S.n - 1; i >= 0; i--) {
    if (!(x[i] === x[i])) {
      S.remove(i);
      continue;
    }
    if (D && !type[i] && Math.abs(x[i] - D.x) < D.w / 2 + 14 && y[i] > D.y + 56) {
      S.delivered++;
      if (S.delivered % 6 === 0) S.events.push({ t: 'deliver', x: x[i], y: y[i], k: S.delivered / S.total });
      S.remove(i);
      continue;
    }
    if (D && type[i] && Math.abs(x[i] - D.x) < D.w / 2 + 20 && y[i] > D.y + 90) {
      S.remove(i);
      continue;
    }
    if (y[i] > H + 40 || x[i] < -34 || x[i] > W + 34) {
      if (!type[i]) {
        S.lost++;
      }
      S.remove(i);
    }
  }
}

/* クリアと失敗の判定 */
export function judge(S, dt) {
  const { own } = S,
    D = S.drain;
  if (D && S.delivered > 0 && !S.done) {
    let act = 0;
    for (let i = 0; i < S.n; i++) if (own[i]) act++;
    const quiet = S.delivered === S._dl;
    S._dl = S.delivered;
    S.finishT =
      (act < 8 || (act < 62 && S.delivered >= D.need && !D.touch)) &&
      quiet &&
      !(act >= 12 && (S.input.mx || S.input.melt))
        ? S.finishT + dt / (act >= 12 ? 2.6 : 1)
        : Math.max(0, S.finishT - dt);
    if ((act === 0 && S.finishT > 0.25) || S.finishT > 1.3) {
      S.done = true;
      S.events.push({ t: 'clear' });
    }
  }
  if (!S.done && !S.failed && S.level.start && S.core.n < 10 && S.delivered === 0 && S.t > 1) {
    S.failed = true;
    S.events.push({ t: 'fail' });
  }
}
