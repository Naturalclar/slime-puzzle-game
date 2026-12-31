/* 1 フレームを作る各段。Renderer.frame が上から順に呼ぶ */

/* 分離ガウスぼかし。s から d へ、(x, y) の向きに一度 */
function blur(gfx, s, d, x, y) {
  gfx.use(gfx.P.blur, d, gfx.view);
  gfx.bind('uTex', s);
  gfx.f('uDir', x / s.w, y / s.h);
  gfx.tri();
}

/* 1. 背景・岩 */
export function drawScene(gfx, sim) {
  const gl = gfx.gl,
    v = gfx.view,
    C = sim.core;
  gl.disable(gl.BLEND);
  gfx.use(gfx.P.scene, gfx.sc, v);
  gfx.bind('uBg', gfx.bg);
  gfx.bind('uMid', gfx.mid);
  gfx.bind('uFg', gfx.fg);
  gfx.bind('uVis', gfx.vis);
  gfx.f('uCam', gfx.cam.x, gfx.cam.y);
  const D = sim.drain;
  gfx.f(
    'uDrain',
    D ? D.x : 0,
    D ? D.y + 16 : 0,
    D ? Math.max(D.open, D.near * 0.35 * (D.ok ? 1 : 0.4)) : 0,
    D ? D.w : 0,
  );
  gfx.f('uCoreP', C.x, C.y);
  gfx.f('uCoreG', C.n > 8 ? Math.min(1.2, C.n / 240) : 0);
  gfx.tri();
}

/* 2. ギミック */
export function drawGadgets(gfx, sim) {
  const gl = gfx.gl,
    v = gfx.view,
    D = sim.drain;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gfx.use(gfx.P.gad, gfx.sc, v);
  gfx.bind('uVis', gfx.vis);
  gl.bindVertexArray(gfx.vao0);
  const G = (k, x, y, w, h, rot, a, b, c) => {
    gl.uniform1i(gfx.cur.u.uKind, k);
    gfx.f('uRect', x, y, w, h);
    gfx.f('uRot', rot || 0);
    gfx.f('uA', a || 0, b || 0, c || 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  for (const h of sim.hots)
    if (h.heat > 0 || h.shown) {
      h.shown =
        (h.shown === undefined ? h.heat : h.shown) + (h.heat - (h.shown === undefined ? h.heat : h.shown)) * 0.05;
      G(4, h.x + h.w / 2, h.y + 6, h.w / 2 + 12, 62, 0, Math.sqrt(Math.max(0, h.shown)));
    }
  for (const w of sim.wheels) G(3, w.x, w.y, w.R + 14, w.R + 14, w.a, w.R, w.blades, w.turn / w.need);
  for (const p of sim.plates)
    G(
      1,
      p.x,
      p.y - 2 + p.press * 7,
      p.w / 2 + 10,
      24,
      0,
      p.on ? 1.05 : Math.max(0.16 + 0.06 * Math.sin(gfx.t * 2.2), Math.min(1, p.load / p.need)),
      Math.max(3, Math.min(9, Math.round(p.w / 15))),
    );
  for (const g of sim.gates) {
    const dx = g.dx || 0,
      dy = g.dy || 0;
    G(
      6,
      g.x + g.w / 2 + dx / 2,
      g.y + g.h / 2 + dy / 2,
      g.w / 2 + 5 + Math.abs(dx) / 2,
      g.h / 2 + 5 + Math.abs(dy) / 2,
      0,
    );
  }
  for (const g of sim.gates) {
    const r = sim.gateRect(g);
    G(0, r.x + g.w / 2, r.y + g.h / 2, g.w / 2 + 6, g.h / 2 + 6, 0, g.open > 0.01 ? 0.5 + 0.5 * g.open : 0.0);
  }
  for (const g of sim.grates) G(2, g.x + g.w / 2, g.y + g.h / 2, g.w / 2 + 4, g.h / 2 + 4, 0, g.drain ? D.open : 0);
  if (D) G(5, D.x, D.y + 19, D.w / 2 + 20, 12, 0, D.w, D.ok ? 0.4 + D.near : 0.1);
}

/* 3. 植物 */
export function drawPlants(gfx, sim) {
  if (!gfx.nPlant) return;
  const gl = gfx.gl,
    v = gfx.view,
    C = sim.core;
  gfx.use(gfx.P.plant, gfx.sc, v);
  gfx.bind('uVis', gfx.vis);
  const pu = new Float32Array(12);
  pu.set([C.n > 8 ? C.x : -9999, C.y, C.r, C.vx]);
  let j = 1;
  for (const c of sim.comps) if (!c.main && c.n > 24 && j < 3) pu.set([c.x, c.y, c.r, c.vx], 4 * j++);
  for (; j < 3; j++) pu.set([-9999, 0, 1, 0], 4 * j);
  gl.uniform4fv(gfx.cur.u.uPush, pu);
  gl.bindVertexArray(gfx.plVao);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 20, gfx.nPlant);
}

/* 4. 流体の場: 粒を足し込み、ぼかして、厚みのマスクを作る。back: 表示を戻す秒数 */
export function drawField(gfx, sim, back) {
  const gl = gfx.gl,
    v = gfx.view;
  const A = gfx.spA,
    n = sim.n;
  for (let i = 0; i < n; i++) {
    const k = i * 5;
    A[k] = sim.x[i] - sim.vx[i] * back;
    A[k + 1] = sim.y[i] - sim.vy[i] * back;
    A[k + 2] = sim.vx[i];
    A[k + 3] = sim.vy[i];
    A[k + 4] = sim.type[i] ? 1 : sim.own[i] || sim.fresh[i] || sim.home[i] ? 0 : 2;
  }
  gfx.use(gfx.P.splat, { fb: gfx.mrt, w: gfx.fld.w, h: gfx.fld.h }, v);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.blendFunc(gl.ONE, gl.ONE);
  gfx.f('uPx', gfx.fld.h / v[3]);
  gfx.f('uR', 13.2);
  gl.bindVertexArray(gfx.spVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gfx.spBuf);
  gl.bufferData(gl.ARRAY_BUFFER, A.subarray(0, n * 5), gl.DYNAMIC_DRAW);
  if (n) gl.drawArrays(gl.POINTS, 0, n);
  gl.disable(gl.BLEND);
  const fs = (gfx.fld.h / 450) * 0.62;
  blur(gfx, gfx.fld, gfx.fl2, fs, 0);
  blur(gfx, gfx.fl2, gfx.fld, 0, fs);
  gfx.use(gfx.P.mask, gfx.msk, v);
  gfx.bind('uTex', gfx.fld);
  gfx.tri();
  blur(gfx, gfx.msk, gfx.b1t, 1.5, 0);
  blur(gfx, gfx.b1t, gfx.b1, 0, 1.5);
  blur(gfx, gfx.b1, gfx.b2t, 3.6, 0);
  blur(gfx, gfx.b2t, gfx.b2, 0, 1.8);
  blur(gfx, gfx.b2, gfx.b2t, 1.7, 0);
  blur(gfx, gfx.b2t, gfx.b2, 0, 1.7);
}

/* 5. 流体の合成: 屈折・吸収・顔・ねらいの点線 */
export function composeFluid(gfx, sim, back, ctl) {
  const gl = gfx.gl,
    v = gfx.view,
    C = sim.core;
  gfx.use(gfx.P.fluid, gfx.out, v);
  gfx.bind('uScene', gfx.sc);
  gfx.bind('uField', gfx.fld);
  gfx.bind('uVel', gfx.vel);
  gfx.bind('uB1', gfx.b1);
  gfx.bind('uB2', gfx.b2);
  gfx.bind('uVis', gfx.vis);
  gfx.f('uMelt', sim.melt);
  gfx.f('uCore', C.n > 8 ? C.x : -9999, C.y, Math.max(20, C.r));
  gfx.f('uPxl', 1.25 / v[2], 1.25 / v[3]);
  const fa = new Float32Array(32),
    fb = new Float32Array(32);
  let nf = 0;
  const f = gfx.face;
  if (C.n > 12 && !sim.level.noFace) {
    const R = Math.min(56, C.r);
    fa.set([C.x - C.vx * back, C.y - C.vy * back - R * 0.06, R, f.op], 0);
    fb.set([f.lx, f.ly, f.tilt, f.mo], 0);
    nf = 1;
  }
  for (const c of sim.comps)
    if (
      !c.main &&
      c.n >= 22 &&
      nf < 8 &&
      !c.anchor &&
      c.asp < 2.7 &&
      !(sim.melt > 0.08 && c.own > c.n * 0.4) &&
      !c.fresh
    ) {
      const q = sim.level.pool ? sim.t - 2.6 - ((c.x * 0.0031) % 1.4) : -1,
        op = q > 0 && (sim.t + c.x * 0.01) % 4.3 > 0.16 ? Math.min(1, q * 5) : 0.02,
        dx = C.x - c.x,
        near = !sim.level.pool && C.n > 8 && Math.hypot(dx, C.y - c.y) < 150 + C.r && c.n > 30 ? 1 : 0;
      c.o = near;
      fa.set([c.x, c.y + c.r * 0.02, Math.min(44, c.r * 0.92), near ? 0.9 : op], nf * 4);
      fb.set(
        [Math.max(-1, Math.min(1, dx / 260)) * (op > 0.1 || near ? 0.8 : 0), 0.1, 0, q > 0.5 && q < 1.4 ? 0.3 : 0],
        nf * 4,
      );
      nf++;
    }
  gl.uniform4fv(gfx.cur.u.uFace, fa);
  gl.uniform4fv(gfx.cur.u.uFace2, fb);
  gl.uniform1i(gfx.cur.u.uNF, nf);
  const am = (ctl && ctl.dots) || [];
  if (am.length) gl.uniform4fv(gfx.cur.u.uAim, new Float32Array(am.slice(0, 24).flat()));
  gl.uniform1i(gfx.cur.u.uNAim, Math.min(24, am.length));
  gfx.tri();
}

/* 6. 粒: 光の塵・体の中の泡・しぶき */
export function drawParticles(gfx, sim) {
  const gl = gfx.gl,
    v = gfx.view,
    n = sim.n,
    A = gfx.spA;
  let m = 0;
  const Q = gfx.fxA,
    put = (x, y, s, k, r, g, b, a) => {
      if (m >= 1390) return;
      const i = m++ * 8;
      Q[i] = x;
      Q[i + 1] = y;
      Q[i + 2] = s;
      Q[i + 3] = k;
      Q[i + 4] = r;
      Q[i + 5] = g;
      Q[i + 6] = b;
      Q[i + 7] = a;
    };
  const S = gfx.mood.sun;
  for (const p of gfx.motes) {
    const T = gfx.t,
      yy = ((p.y + T * 0.006 * (0.4 + p.s)) % 1) * 640 - 20,
      sp = 60 + yy * 0.42,
      x = gfx.light[0] + (p.x - 0.5) * 2 * sp + Math.sin(T * 0.3 + p.p) * 14 + yy * 0.06;
    if (sim.sdf(x, yy) < 5) continue;
    const tw = 0.5 + 0.5 * Math.sin(T * (0.5 + p.s) + p.p);
    put(x, yy, 1 + p.s * 1.8, 0, S[0], S[1], S[2], 0.5 * tw * Math.exp(-yy / 520));
  }
  for (let i = 0; i < n; i++)
    if (sim.bub[i] && !sim.type[i]) {
      const q = sim.bub[i] / 250;
      put(
        A[i * 5] + Math.sin(q * 40) * 2,
        A[i * 5 + 1],
        0.9 + q * q * 3.0,
        2,
        0.62,
        1.0,
        0.34,
        sim.cnt[i] > 13 ? 0.62 : 0,
      );
    }
  for (const p of gfx.fx) {
    const q = p.t / p.life,
      a = p.a * (p.k === 1 ? Math.sin(Math.min(1, q * 1.3 + 0.15) * Math.PI) : 1 - q * q);
    put(p.x, p.y, p.s, p.k, p.c[0], p.c[1], p.c[2], Math.max(0, a));
  }
  if (m) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gfx.use(gfx.P.fx, gfx.out, v);
    gfx.f('uPx', gfx.h / v[3]);
    gl.bindVertexArray(gfx.fxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gfx.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, Q.subarray(0, m * 8), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, m);
    gl.disable(gl.BLEND);
  }
}

/* 7. ブルームと仕上げ */
export function finish(gfx) {
  const v = gfx.view;
  gfx.use(gfx.P.bright, gfx.br, v);
  gfx.bind('uTex', gfx.out);
  gfx.f('uPxl', 1 / gfx.w, 1 / gfx.h);
  gfx.tri();
  blur(gfx, gfx.br, gfx.brt, 1.5, 0);
  blur(gfx, gfx.brt, gfx.br, 0, 1.5);
  gfx.use(gfx.P.copy, gfx.bs, v);
  gfx.bind('uTex', gfx.br);
  gfx.tri();
  blur(gfx, gfx.bs, gfx.bst, 1.5, 0);
  blur(gfx, gfx.bst, gfx.bs, 0, 1.5);
  blur(gfx, gfx.bs, gfx.bst, 1.6, 0);
  blur(gfx, gfx.bst, gfx.bs, 0, 1.6);
  gfx.use(gfx.P.final, null, v);
  gfx.bind('uTex', gfx.out);
  gfx.bind('uBloom', gfx.br);
  gfx.bind('uBloom2', gfx.bs);
  gfx.f('uFade', gfx.fade);
  gfx.f('uExp', gfx.mood.exp);
  gfx.f('uIris', ...gfx.iris);
  gfx.f('uRes', gfx.w, gfx.h);
  gfx.tri();
}
