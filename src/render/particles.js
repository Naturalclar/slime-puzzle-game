/* ---- 粒 ---- */
function puff(gfx, o) {
  if (gfx.fx.length < 700)
    gfx.fx.push(
      Object.assign(
        { x: 0, y: 0, vx: 0, vy: 0, s: 3, k: 0, c: [1, 1, 1], a: 1, life: 1, t: 0, g: 0, grow: 0, dr: 0.98 },
        o,
      ),
    );
}

/* エンジンの出来事 e.t に応じて粒を出す */
export function emit(gfx, e, sim) {
  const m = gfx.mood,
    rnd = (a, b) => a + Math.random() * (b - a),
    green = [0.42, 0.95, 0.1],
    wat = [m.fogB[0] * 3 + 0.25, m.fogB[1] * 3 + 0.35, m.fogB[2] * 3 + 0.35];
  if (e.t === 'steam')
    puff(gfx, {
      x: e.x,
      y: e.y - 4,
      vx: rnd(-14, 14),
      vy: rnd(-80, -34),
      s: rnd(5, 11),
      grow: rnd(10, 20),
      k: 1,
      c: e.w ? [0.5, 0.54, 0.56] : [0.42, 0.58, 0.32],
      a: rnd(0.14, 0.3),
      life: rnd(0.9, 1.9),
      dr: 0.985,
    });
  if (e.t === 'cooled')
    for (let i = 0; i < 40; i++)
      puff(gfx, {
        x: e.x + rnd(-180, 180),
        y: e.y - 4,
        vx: rnd(-20, 20),
        vy: rnd(-90, -30),
        s: rnd(8, 16),
        grow: 18,
        k: 1,
        c: [0.5, 0.54, 0.56],
        a: 0.22,
        life: rnd(1.2, 2.4),
        dr: 0.985,
      });
  if (e.t === 'land' && e.v > 330)
    for (let i = 0; i < 7; i++) {
      const s = i % 2 ? 1 : -1;
      puff(gfx, {
        x: e.x + s * rnd(20, 40),
        y: e.y + 28,
        vx: s * rnd(40, 150),
        vy: rnd(-150, -40),
        s: rnd(1.4, 3),
        k: 4,
        c: green,
        a: 0.9,
        life: rnd(0.3, 0.6),
        g: 900,
      });
    }
  if (e.t === 'spit')
    for (let i = 0; i < 6; i++)
      puff(gfx, {
        x: e.x,
        y: e.y,
        vx: rnd(-90, 90) + (sim.shot ? sim.shot.vx * 0.4 : 0),
        vy: rnd(-90, 60) + (sim.shot ? sim.shot.vy * 0.4 : 0),
        s: rnd(1.2, 2.6),
        k: 4,
        c: green,
        a: 0.9,
        life: rnd(0.3, 0.6),
        g: 900,
      });
  if (e.t === 'absorb')
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.28;
      puff(gfx, {
        x: e.x + Math.cos(a) * 46,
        y: e.y + Math.sin(a) * 40,
        vx: -Math.cos(a) * 60,
        vy: -Math.sin(a) * 60,
        s: rnd(3, 6),
        k: 0,
        c: [0.7, 1.4, 0.25],
        a: 0.8,
        life: 0.5,
      });
    }
  if (e.t === 'plateOn')
    for (let i = 0; i < 16; i++)
      puff(gfx, {
        x: e.x + rnd(-44, 44),
        y: e.y - 6,
        vx: rnd(-10, 10),
        vy: rnd(-70, -20),
        s: rnd(2, 4),
        k: 0,
        c: m.goal,
        a: 1,
        life: rnd(0.7, 1.4),
      });
  if (e.t === 'gate')
    for (let i = 0; i < 14; i++)
      puff(gfx, {
        x: e.x + rnd(-14, 14),
        y: e.y + rnd(-60, 60),
        vx: rnd(-20, 20),
        vy: rnd(0, 40),
        s: rnd(3, 8),
        grow: 8,
        k: 1,
        c: [0.22, 0.19, 0.13],
        a: 0.22,
        life: rnd(0.8, 1.6),
      });
  if (e.t === 'deliver')
    puff(gfx, {
      x: e.x,
      y: e.y - 30,
      vx: rnd(-20, 20),
      vy: rnd(-110, -60),
      s: rnd(3, 6),
      k: 0,
      c: m.goal,
      a: 1.2,
      life: rnd(0.6, 1.2),
    });
  if (e.t === 'drip') {
    puff(gfx, { x: e.x, y: e.y, s: 2, grow: 26, k: 3, c: wat, a: 0.35, life: 0.55 });
    for (let i = 0; i < 4; i++)
      puff(gfx, {
        x: e.x,
        y: e.y - 2,
        vx: rnd(-46, 46),
        vy: rnd(-90, -40),
        s: rnd(0.8, 1.5),
        k: 4,
        c: wat,
        a: 0.7,
        life: 0.4,
        g: 700,
      });
  }
}

/* 粒を進め、寿命の尽きたものを捨てる。鍾乳石の先からはしずくを落とす */
export function tickParticles(gfx, dt, sim) {
  const F = gfx.fx;
  for (let i = F.length - 1; i >= 0; i--) {
    const p = F[i];
    p.t += dt;
    if (p.t >= p.life) {
      F[i] = F[F.length - 1];
      F.pop();
      continue;
    }
    p.vy += p.g * dt;
    const d = Math.pow(p.dr, dt * 60);
    p.vx *= d;
    p.vy *= d;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.s += p.grow * dt;
    if (p.fall && sim.sdf(p.x, p.y + 3) < 0) {
      p.t = 9;
      emit(gfx, { t: 'drip', x: p.x, y: p.y + 1 }, sim);
      if (gfx.onDrip) gfx.onDrip(p.x);
    }
  }
  if (gfx.tips && gfx.tips.length && Math.random() < dt * 0.7) {
    const t = gfx.tips[(Math.random() * gfx.tips.length) | 0];
    puff(gfx, {
      x: t[0],
      y: t[1],
      vy: 10,
      s: 1.7,
      k: 4,
      c: [gfx.mood.ambT[0] * 2, gfx.mood.ambT[1] * 2.4, gfx.mood.ambT[2] * 2.4],
      a: 0.8,
      life: 3,
      g: 900,
      dr: 1,
      fall: 1,
    });
  }
}
