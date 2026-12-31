/* 近傍探索: 影響半径の格子に粒を振り分け、近いペアを pi / pj に並べる */
import { PADX, PADY, HR, MAXP } from './constants.js';

export function neighbors(S) {
  const { x, y, n, cell, order, cidx, gcw, gch, pi, pj, pq, pnx, pny } = S;
  cell.fill(0);
  for (let i = 0; i < n; i++) {
    let cx = ((x[i] + PADX) / HR) | 0,
      cy = ((y[i] + PADY) / HR) | 0;
    cx = cx < 0 ? 0 : cx >= gcw ? gcw - 1 : cx;
    cy = cy < 0 ? 0 : cy >= gch ? gch - 1 : cy;
    const c = cy * gcw + cx;
    cidx[i] = c;
    cell[c + 1]++;
  }
  for (let c = 0; c < gcw * gch; c++) cell[c + 1] += cell[c];
  const pos = S._pos || (S._pos = new Int32Array(gcw * gch + 1));
  pos.set(cell);
  for (let i = 0; i < n; i++) order[pos[cidx[i]]++] = i;
  let m = 0;
  const H2 = HR * HR;
  for (let cy = 0; cy < gch; cy++)
    for (let cx = 0; cx < gcw; cx++) {
      const c = cy * gcw + cx,
        a0 = cell[c],
        a1 = cell[c + 1];
      if (a0 === a1) continue;
      for (let k = 0; k < 5; k++) {
        const ox = k === 0 ? 0 : k === 1 ? 1 : k - 3,
          oy = k < 2 ? 0 : 1;
        const nx = cx + ox,
          ny = cy + oy;
        if (nx < 0 || nx >= gcw || ny >= gch) continue;
        const d = ny * gcw + nx,
          b0 = cell[d],
          b1 = cell[d + 1];
        for (let a = a0; a < a1; a++) {
          const i = order[a],
            xi = x[i],
            yi = y[i];
          for (let b = k === 0 ? a + 1 : b0; b < b1; b++) {
            const j = order[b],
              dx = x[j] - xi,
              dy = y[j] - yi,
              r2 = dx * dx + dy * dy;
            if (r2 < H2 && m < MAXP) {
              const r = Math.sqrt(r2) + 1e-6;
              pi[m] = i;
              pj[m] = j;
              pq[m] = 1 - r / HR;
              pnx[m] = dx / r;
              pny[m] = dy / r;
              m++;
            }
          }
        }
      }
    }
  S.np = m;
}
