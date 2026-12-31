/* 操作: 接地の判定、はねる、体の一部を吐く */

/* 接地とジャンプ。{ grounded, float } を返す */
export function jump(S, M, melted, dt) {
  const { x, y, vx, vy, type, own, n } = S,
    inp = S.input,
    C = S.core;
  let gc = 0;
  for (let i = 0; i < n; i++) if (own[i] && S.gnd[i] && y[i] > C.y + C.r * 0.12) gc++;
  const grounded = gc >= 3;
  C.ground = grounded ? 1 : 0;
  S.coyote = grounded ? 12 : S.coyote - 1;
  S.jumpBuf = inp.jump ? 14 : S.jumpBuf - 1;
  inp.jump = false;
  S.jumpT--;
  if (!grounded) S.airT += dt;
  else {
    if (S.airT > 0.16 && M) S.events.push({ t: 'land', v: S.lastVy || 0, x: C.x, y: C.y, n: M.n });
    S.airT = 0;
  }
  S.lastVy = C.vy;
  const float = M && M.sub > 0.35;
  S.burn = Math.max(0, (S.burn || 0) - 1);
  S.crouch = S.crouch === undefined ? -1 : S.crouch;
  if (S.jumpBuf > 0 && (S.coyote > 0 || float) && M && !melted && S.jumpT <= 0 && S.crouch < 0 && !S.burn) {
    S.crouch = float && !grounded ? 0 : 5;
    S.jumpBuf = 0;
  }
  if (S.crouch > 0 && M) {
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        const h = (C.y + C.r * 0.8 - y[i]) / C.r;
        vy[i] += h * 62;
        vx[i] += ((x[i] - C.x) / C.r) * 34;
      }
    S.crouch--;
  } else if (S.crouch === 0 && M && !melted) {
    S.crouch = -1;
    const light = Math.max(0.86, Math.min(1.75, Math.sqrt(240 / Math.max(40, M.n)))),
      vj = 575 * light * (float && !grounded ? 1.04 : 1);
    for (let i = 0; i < n; i++)
      if (S.comp[i] === S.main && !type[i]) {
        const up = Math.max(-1, Math.min(1, (C.y - y[i]) / C.r));
        vy[i] = -vj * (1 + 0.13 * up);
        vx[i] = C.vx + (vx[i] - C.vx) * 0.3;
      }
    S.jumpBuf = 0;
    S.coyote = 0;
    S.jumpT = 26;
    S.events.push({ t: 'jump', x: C.x, y: C.y + C.r * 0.6, n: M.n });
  }
  return { grounded, float };
}

/* 吐く。進行方向の先端にある粒から切り離す */
export function spit(S, M, melted) {
  const { x, y, vx, vy, own, fresh, n } = S,
    inp = S.input,
    C = S.core;
  if (inp.spit && M && !melted) {
    const want = Math.max(18, Math.round(inp.spit.n || 32));
    if (M.n - want >= 45) {
      const l = Math.hypot(inp.spit.vx, inp.spit.vy) || 1,
        ux = inp.spit.vx / l,
        uy = inp.spit.vy / l,
        idx = [];
      for (let i = 0; i < n; i++) if (own[i] && S.comp[i] === S.main) idx.push(i);
      const sc = i => {
        const a = (x[i] - C.x) * ux + (y[i] - C.y) * uy,
          b = Math.abs((x[i] - C.x) * uy - (y[i] - C.y) * ux);
        return a - b * 0.9;
      };
      idx.sort((a, b) => sc(b) - sc(a));
      for (const i of idx.slice(0, want)) {
        own[i] = 0;
        fresh[i] = 70;
        S.shot = inp.spit;
        vx[i] = inp.spit.vx;
        vy[i] = inp.spit.vy;
        x[i] += ux * 7;
        y[i] += uy * 7;
        S.qx[i] = S.qy[i] = 0;
      }
      for (const i of idx.slice(want)) {
        vx[i] -= inp.spit.vx * 0.09;
      }
      S.events.push({ t: 'spit', x: C.x + ux * C.r, y: C.y + uy * C.r });
    } else S.events.push({ t: 'nospit' });
  }
  inp.spit = null;
}
