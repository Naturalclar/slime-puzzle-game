import { SP, MAX } from './constants.js';

/* 連結成分と、プレイヤー本体の判定 */
export function label(S) {
  const { n, type, comp, own, pi, pj, pq, np, x, y, vx, vy, fresh, stray } = S;
  const uf = S._uf || (S._uf = new Int32Array(MAX));
  for (let i = 0; i < n; i++) uf[i] = i;
  const find = a => {
    while (uf[a] !== a) {
      uf[a] = uf[uf[a]];
      a = uf[a];
    }
    return a;
  };
  for (let k = 0; k < np; k++) {
    const i = pi[k],
      j = pj[k];
    if (type[i] || type[j] || pq[k] < 0.16 || S.home[i] !== S.home[j] || (S.level.pool && own[i] !== own[j])) continue;
    if (fresh[i] > 0 !== fresh[j] > 0) continue;
    const a = find(i),
      b = find(j);
    if (a !== b) uf[a] = b;
  }
  const map = new Map(),
    comps = [];
  for (let i = 0; i < n; i++) {
    if (type[i]) {
      comp[i] = -1;
      continue;
    }
    const r = find(i);
    let c = map.get(r);
    if (c === undefined) {
      c = comps.length;
      map.set(r, c);
      comps.push({
        n: 0,
        own: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        wet: 0,
        main: false,
        fresh: fresh[i] > 0,
        anchor: S.home[i],
      });
    }
    const C = comps[c];
    comp[i] = c;
    C.n++;
    C.own += own[i];
    C.x += x[i];
    C.y += y[i];
    C.vx += vx[i];
    C.vy += vy[i];
    C.wet += S.wet[i];
    C.xx = (C.xx || 0) + x[i] * x[i];
    C.yy = (C.yy || 0) + y[i] * y[i];
  }
  let main = -1;
  for (let c = 0; c < comps.length; c++) {
    const C = comps[c];
    C.x /= C.n;
    C.y /= C.n;
    C.asp = Math.sqrt((Math.max(0, C.xx / C.n - C.x * C.x) + 4) / (Math.max(0, C.yy / C.n - C.y * C.y) + 4));
    C.vx /= C.n;
    C.vy /= C.n;
    C.wet /= C.n;
    C.r = Math.sqrt((C.n * SP * SP * 0.87) / Math.PI);
    C.sub = Math.min(1, (C.wet * C.r) / 5.2);
    if (C.own && (main < 0 || C.own > comps[main].own)) main = c;
  }
  S.comps = comps;
  S.main = main;
  let gained = 0;
  if (main >= 0) {
    const M = comps[main];
    M.main = true;
    const melting = S.input.melt;
    for (let i = 0; i < n; i++) {
      if (type[i]) continue;
      if (comp[i] === main) {
        if (!own[i]) {
          if (S.level.pool) continue;
          own[i] = 1;
          gained++;
          S.qx[i] = x[i] - M.x;
          S.qy[i] = y[i] - M.y;
        }
        stray[i] = 0;
      } else if (own[i] && !melting) {
        stray[i] += 1;
        if (stray[i] > 200) {
          own[i] = 0;
          stray[i] = 0;
        }
      }
    }
    if (gained >= 6) S.events.push({ t: 'absorb', n: gained, x: M.x, y: M.y });
  }
}
