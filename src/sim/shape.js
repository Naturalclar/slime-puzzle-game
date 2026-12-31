/* シェイプマッチング（ぷるぷる）。固まっている体を休む形へ引き戻し、はみ出した分は塑性流動で形のほうを変える */
export function matchShape(S, M, melted) {
  const { x, y, type, own, n } = S,
    C = S.core;
  if (M && !melted && M.n > 20) {
    let cx = 0,
      cy = 0,
      qx = 0,
      qy = 0,
      m = 0;
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        cx += x[i];
        cy += y[i];
        qx += S.qx[i];
        qy += S.qy[i];
        m++;
      }
    cx /= m;
    cy /= m;
    qx /= m;
    qy /= m;
    let a = 0,
      b = 0;
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        const dx = x[i] - cx,
          dy = y[i] - cy,
          ex = S.qx[i] - qx,
          ey = S.qy[i] - qy;
        a += dx * ex + dy * ey;
        b += dy * ex - dx * ey;
      }
    const l = Math.hypot(a, b) || 1,
      co = a / l,
      si = b / l,
      ramp = Math.min(1, S.gelT * 3 + 0.06) * (1 - S.melt);
    C.ang = Math.atan2(si, co);
    /* 休む形は、すこし平たいまんじゅう。そこから大きくはみ出した所だけ、なめらかに引き戻す */
    const ea = 1 / (M.r * 1.1),
      eb = 1 / (M.r * 0.98);
    let over = 0;
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        const u = (x[i] - cx) * ea,
          v = (y[i] - cy) * eb,
          e = Math.sqrt(u * u + v * v);
        if (e > 1) over += Math.min(1, e - 1);
      }
    over /= m;
    const firm = Math.max(0, 1 - over * 9),
      st = 0.02 * ramp * (0.1 + 0.9 * firm),
      pl = 0.028 + 0.25 * (1 - firm);
    const fs =
      S.airT > 0.03 && S.gelT > 0.5
        ? 1 +
          Math.min(0.24, Math.max(0, Math.abs(C.vy) - 130) / 1500) -
          (Math.abs(C.vy) < 130 ? 0.07 * (1 - Math.abs(C.vy) / 130) : 0)
        : 1;
    S.fs = (S.fs || 1) + (fs - (S.fs || 1)) * 0.12;
    const FS = S.fs;
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        const ex = S.qx[i] - qx,
          ey = S.qy[i] - qy,
          gx = (co * ex - si * ey) / FS + cx,
          gy = (si * ex + co * ey) * FS + cy,
          dx = x[i] - cx,
          dy = y[i] - cy;
        const ux = dx * FS,
          uy = dy / FS,
          u = dx * ea * FS,
          v = (dy * eb) / FS,
          e = Math.sqrt(u * u + v * v);
        x[i] += (gx - x[i]) * st;
        y[i] += (gy - y[i]) * st;
        if (e > 1) {
          const k = 0.046 * ramp * Math.min(1, (e - 1) * 3) * (1 - 1 / e);
          x[i] -= dx * k;
          y[i] -= dy * k;
        }
        S.qx[i] = ex + (co * ux + si * uy - ex) * pl;
        S.qy[i] = ey + (-si * ux + co * uy - ey) * pl;
      }
  } else if (M)
    for (let i = 0; i < n; i++)
      if (own[i]) {
        S.qx[i] = x[i] - M.x;
        S.qy[i] = y[i] - M.y;
      }
}
