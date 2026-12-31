/* 重力・浮力・移動・まとまる力。melted: とけているか、grounded / float: 接地・浮いているか */
export function applyForces(S, M, { melted, grounded, float }, dt) {
  const { x, y, vx, vy, type, own, wet, fresh, comps, n } = S,
    inp = S.input;
  const gS = 1250,
    gW = 1150,
    drive = melted ? 0.35 + (M ? M.sub * 0.45 : 0) : 1;
  let tx = 0,
    gain = 0;
  if (M) {
    const lite = Math.max(1, Math.min(1.25, Math.sqrt(240 / Math.max(60, M.n))));
    tx = inp.mx * 235 * drive * lite;
    gain = (grounded ? 15 : float ? 7 : 8) * (inp.mx || grounded ? 1 : 0.15) * (melted ? 0.3 + M.sub * 0.4 : 1);
  }
  for (let i = 0; i < n; i++) {
    if (fresh[i] > 0) fresh[i]--;
    S.age[i] += dt;
    if (S.anchor && S.home[i]) {
      /* 題字: 元の形へ戻ろうとする */
      let ax = (S.hx0[i] - x[i]) * 190,
        ay = (S.hy0[i] - y[i]) * 190 + 60;
      const q = S.poke;
      if (q) {
        const ex = x[i] - q.x,
          ey = y[i] - q.y,
          e2 = ex * ex + ey * ey,
          rr = q.r || 46;
        if (e2 < rr * rr * 4) {
          const g = Math.exp(-e2 / (rr * rr));
          const l = Math.sqrt(e2) + 1;
          ax += (ex / l) * g * 5200 + q.vx * g * 9;
          ay += (ey / l) * g * 5200 + q.vy * g * 9;
        }
      }
      vx[i] += ax * dt;
      vy[i] += ay * dt;
      vx[i] *= 0.972;
      vy[i] *= 0.972;
      continue;
    }
    if (type[i]) {
      vy[i] += gW * dt;
      continue;
    }
    if (fresh[i] > 60 && S.shot) {
      const q = (70 - fresh[i]) * dt;
      vx[i] = S.shot.vx;
      vy[i] = S.shot.vy + gS * q;
      continue;
    }
    const c = S.comp[i],
      K = c >= 0 && c < comps.length ? comps[c] : null,
      w = wet[i],
      isM = c === S.main,
      liq = own[i] && melted;
    /* 浮力: ゲルは浮き、とけると沈む */
    const buoy = K ? Math.max(Math.min(1, w * 1.6), K.sub) : Math.min(1, w * 1.7);
    vy[i] += (liq ? gS * (1 + 0.95 * buoy) : gS * (1 - 1.55 * buoy)) * dt;
    if (buoy > 0.1) {
      const dr = Math.pow(liq ? 0.975 : 0.966, buoy);
      vx[i] *= dr;
      vy[i] *= dr;
    }
    S.slick[i] = 0;
    if (liq && S.drain && S.drain.open > 0.5) {
      const e = S.drain.x - x[i];
      if (Math.abs(e) < 260 && Math.abs(S.drain.y - y[i]) < 70) vx[i] += Math.sign(e) * 5.5;
    }
    if (!K) continue;
    if (isM) vx[i] += Math.max(-26, Math.min(26, (tx - M.vx) * gain * dt));
    if (isM && !liq) {
      const br = (Math.sin(S.t * 3.1) * (grounded && !inp.mx ? 62 : 0)) / K.r;
      vy[i] += (K.y - y[i]) * br * dt;
      vx[i] -= (K.x - x[i]) * br * dt;
    }
    if (!liq) {
      /* まとまる力 */
      let cx = K.x,
        cy = K.y,
        R = K.r,
        f = 210;
      if (!isM && own[i] && M && !fresh[i]) {
        const ddx = M.x - x[i],
          ddy = M.y - y[i],
          dd = Math.hypot(ddx, ddy);
        if (dd < 330 + M.r) {
          cx = M.x;
          cy = M.y;
          R = 30;
          f = 1250;
        }
      }
      const dx = cx - x[i],
        dy = cy - y[i],
        d = Math.hypot(dx, dy) + 1e-6;
      if (d > R * 1.35) S.slick[i] = 1;
      if (d > R * 0.55) {
        const a = (f * Math.min(2.2, (d / R - 0.55) * 1.5)) / d;
        vx[i] += dx * a * dt;
        vy[i] += dy * a * dt * 0.8;
      }
    }
  }
}

/* 粘性。相手の種類で強さが変わる */
export function applyViscosity(S, melted) {
  const { vx, vy, type, own, fresh, pi, pj, pq, pnx, pny, np } = S;
  for (let k = 0; k < np; k++) {
    const i = pi[k],
      j = pj[k],
      q = pq[k],
      ti = type[i],
      tj = type[j];
    let mu;
    if (fresh[i] > 20 !== fresh[j] > 20) continue;
    if (ti !== tj) mu = 0.012;
    else if (ti) mu = 0.01;
    else mu = own[i] && own[j] && melted ? 0.035 : 0.13;
    const dvx = vx[j] - vx[i],
      dvy = vy[j] - vy[i],
      f = mu * q,
      u = dvx * pnx[k] + dvy * pny[k],
      g = u < 0 ? f * 0.6 * -u : 0;
    const ix = f * dvx - g * pnx[k],
      iy = f * dvy - g * pny[k];
    vx[i] += ix;
    vy[i] += iy;
    vx[j] -= ix;
    vy[j] -= iy;
  }
}

/* 速度の上限を掛けて、位置を予測する */
export function predict(S, melted, dt) {
  const { x, y, px, py, vx, vy, type, own, fresh, n } = S;
  const soft = S.gelT < 0.55 && !melted && S.jumpT <= 0;
  const VM = 950;
  for (let i = 0; i < n; i++) {
    if (soft && own[i] && !type[i] && vy[i] < -120 && !fresh[i]) vy[i] = -120 + (vy[i] + 120) * 0.5;
    const s = Math.hypot(vx[i], vy[i]);
    if (s > VM) {
      vx[i] *= VM / s;
      vy[i] *= VM / s;
    }
    px[i] = x[i];
    py[i] = y[i];
    x[i] += vx[i] * dt;
    y[i] += vy[i] * dt;
  }
}
