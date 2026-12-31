/* 二重密度緩和（2反復）。Clavet, Beaudoin, Poulin 2005 */
import { HR, RHO0 } from './constants.js';

/* kP: 圧力、kI: 圧力の積分、kN: 近傍の反発、dec: 積分の減衰、rel: 緩和 */
const KN = { kP: 1.6, kI: 0, kN: 2.0, dec: 0.99, rel: 0.55 };

export function relaxDensity(S, melted) {
  const { x, y, type, own, rho, rhn, P, wet, pi, pj, pq, pnx, pny, n, np } = S;
  for (let it = 0; it < 2; it++) {
    if (it)
      for (let k = 0; k < np; k++) {
        const i = pi[k],
          j = pj[k],
          dx = x[j] - x[i],
          dy = y[j] - y[i],
          r = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        pq[k] = r < HR ? 1 - r / HR : 0;
        pnx[k] = dx / r;
        pny[k] = dy / r;
      }
    for (let i = 0; i < n; i++) {
      rho[i] = 0;
      rhn[i] = 0;
      if (!it) {
        S.ax[i] = 0;
        S.cnt[i] = 0;
      }
    }
    for (let k = 0; k < np; k++) {
      const i = pi[k],
        j = pj[k],
        q = pq[k],
        q2 = q * q;
      rho[i] += q2;
      rho[j] += q2;
      rhn[i] += q2 * q;
      rhn[j] += q2 * q;
      if (!it) {
        S.cnt[i]++;
        S.cnt[j]++;
        if (type[i] !== type[j]) {
          S.ax[i]++;
          S.ax[j]++;
        }
      }
    }
    const { kP, kI, kN, dec, rel } = KN;
    for (let i = 0; i < n; i++) {
      const e = rho[i] - RHO0;
      let p = P[i] * (e < -0.5 ? 0.9 : dec) + kI * e;
      if (p < 0) p = 0;
      else if (p > 6) p = 6;
      P[i] = p;
      const att = type[i] ? 0.16 : own[i] && melted ? 0.16 : 0.3;
      rho[i] = p + (e > 0 ? kP * e : att * kP * e);
      rhn[i] *= kN;
    }
    for (let k = 0; k < np; k++) {
      const q = pq[k];
      if (q <= 0) continue;
      const i = pi[k],
        j = pj[k];
      let p = rho[i] + rho[j];
      if (type[i] !== type[j] && p < 0) p = 0;
      const D = 0.25 * q * (p + (rhn[i] + rhn[j]) * q) * rel,
        dx = D * pnx[k],
        dy = D * pny[k];
      x[i] -= dx;
      y[i] -= dy;
      x[j] += dx;
      y[j] += dy;
    }
  }
  for (let i = 0; i < n; i++) wet[i] += ((type[i] ? 0 : S.cnt[i] ? S.ax[i] / S.cnt[i] : 0) - wet[i]) * 0.08;
}
