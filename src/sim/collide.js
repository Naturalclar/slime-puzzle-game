import { PADX, PADY, CELL, GW, GH, PR } from './constants.js';

/* 地形・扉・格子・石皿・水車との衝突 */
export function collide(S, dt, melted) {
  const { x, y, type, own, contact, gnd, hx, hy } = S,
    sd = S.sd,
    n = S.n;
  for (let i = 0; i < n; i++) {
    contact[i] = 0;
    gnd[i] = 0;
    const liq = own[i] && melted,
      fr = type[i] ? 0.004 : liq ? 0.012 : S.slick[i] ? 0.02 : own[i] ? 0.13 : 0.3;
    for (let rep = 0; rep < 2; rep++) {
      let gx = (x[i] + PADX) / CELL - 0.5,
        gy = (y[i] + PADY) / CELL - 0.5;
      gx = gx < 0 ? 0 : gx > GW - 1.001 ? GW - 1.001 : gx;
      gy = gy < 0 ? 0 : gy > GH - 1.001 ? GH - 1.001 : gy;
      const ix = gx | 0,
        iy = gy | 0,
        fx = gx - ix,
        fy = gy - iy,
        k = iy * GW + ix,
        a = sd[k],
        b = sd[k + 1],
        c = sd[k + GW],
        d = sd[k + GW + 1];
      const v = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      if (v >= PR) break;
      let nx = (b - a) * (1 - fy) + (d - c) * fy,
        ny = (c - a) * (1 - fx) + (d - b) * fx;
      const l = Math.hypot(nx, ny);
      if (l < 1e-5) {
        ny = -1;
        nx = 0;
      } else {
        nx /= l;
        ny /= l;
      }
      x[i] += nx * (PR - v);
      y[i] += ny * (PR - v);
      contact[i] = fr;
      hx[i] = nx;
      hy[i] = ny;
      if (ny < -0.45) gnd[i] = 1;
    }
  }
  const box = (bx, by, bw, bh, vx, vy, test, cb) => {
    const x0 = bx - PR,
      x1 = bx + bw + PR,
      y0 = by - PR,
      y1 = by + bh + PR;
    for (let i = 0; i < n; i++) {
      const X = x[i],
        Y = y[i];
      if (X <= x0 || X >= x1 || Y <= y0 || Y >= y1 || (test && !test(i))) continue;
      /* 前フレームの側へ戻す（薄い板の突き抜け防止） */
      const pY = S.py[i];
      let l = X - x0,
        r = x1 - X,
        t = Y - y0,
        b = y1 - Y;
      if (pY <= y0 + 1.5) {
        l = r = b = 1e9;
      } else if (pY >= y1 - 1.5) {
        l = r = t = 1e9;
      }
      const m = Math.min(l, r, t, b);
      let nx = 0,
        ny = 0;
      if (m === t) {
        y[i] = y0;
        ny = -1;
      } else if (m === b) {
        y[i] = y1;
        ny = 1;
      } else if (m === l) {
        x[i] = x0;
        nx = -1;
      } else {
        x[i] = x1;
        nx = 1;
      }
      x[i] += vx * dt * 0.5;
      contact[i] = type[i] ? 0.004 : own[i] ? (melted ? 0.012 : 0.13) : 0.3;
      hx[i] = nx;
      hy[i] = ny;
      if (ny < 0) gnd[i] = 1;
      if (cb) cb(i, nx, ny);
    }
  };
  for (const g of S.gates) {
    const r = S.gateRect(g);
    box(r.x, r.y, r.w, r.h, 0, 0);
  }
  for (const g of S.grates) {
    const open = !g.drain || S.drain.open > 0.5;
    box(
      g.x,
      g.y,
      g.w,
      g.h,
      0,
      0,
      i => !(type[i] || (own[i] && melted && open)),
      g.drain
        ? i => {
            if (own[i]) S.drain.touch = 6;
          }
        : null,
    );
  }
  for (const p of S.plates) {
    p.touch = p.touch || new Set();
    p.touch.clear();
    p.wn = 0;
    box(p.x - p.w / 2, p.y - 10 + p.press * 7, p.w, 16, 0, 0, null, (i, nx, ny) => {
      if (ny < 0) {
        if (type[i]) p.wn++;
        else if (S.comp[i] >= 0) p.touch.add(S.comp[i]);
      }
    });
  }
  for (const w of S.wheels) rotor(S, w, dt, w.blades, 12, w.R, 4.5);
  for (const b of S.beams) rotor(S, b, dt, 2, 0, b.len / 2, b.thick);
}

/* 回る羽根との衝突。受けた力の合計（トルク）を w.tq に残す */
function rotor(S, w, dt, blades, r0, R, th) {
  const { x, y, n, type } = S;
  let tq = 0;
  const lim = (R + th + PR) * (R + th + PR),
    rad = th + PR;
  const step = (Math.PI * 2) / blades;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - w.x,
      dy = y[i] - w.y,
      r2 = dx * dx + dy * dy;
    if (r2 > lim) continue;
    const r = Math.sqrt(r2) + 1e-6;
    if (r0 && r < r0 + PR) {
      const f = (r0 + PR) / r;
      x[i] = w.x + dx * f;
      y[i] = w.y + dy * f;
      continue;
    }
    const a = Math.atan2(dy, dx) - w.a,
      k = Math.round(a / step),
      ba = w.a + k * step,
      ux = Math.cos(ba),
      uy = Math.sin(ba);
    let s = dx * ux + dy * uy;
    s = Math.max(r0, Math.min(R, s));
    const ex = dx - ux * s,
      ey = dy - uy * s,
      d = Math.hypot(ex, ey);
    if (d >= rad) continue;
    let nx, ny;
    if (d < 1e-4) {
      nx = -uy;
      ny = ux;
    } else {
      nx = ex / d;
      ny = ey / d;
    }
    const pen = rad - d;
    x[i] += nx * pen;
    y[i] += ny * pen;
    S.contact[i] = type[i] ? 0.002 : 0.06;
    S.hx[i] = nx;
    S.hy[i] = ny;
    if (ny < -0.4) S.gnd[i] = 1;
    tq -= ux * s * (ny * pen) - uy * s * (nx * pen);
  }
  w.tq = tq / dt;
}
