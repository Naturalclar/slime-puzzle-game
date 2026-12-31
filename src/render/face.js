/* 表情: まばたき・視線・口・傾き */
export function tickFace(gfx, dt, sim, ctl) {
  const f = gfx.face,
    C = sim.core;
  f.next -= dt;
  if (f.next < 0) {
    f.bl = 0.17;
    f.next = Math.random() < 0.2 ? 0.22 : 1.8 + Math.random() * 3.6;
  }
  f.bl -= dt;
  const k = 1 - Math.pow(0.0005, dt);
  let lx = Math.max(-1, Math.min(1, C.vx / 170)),
    ly = Math.max(-1, Math.min(1, C.vy / 420));
  if (Math.abs(lx) < 0.12) lx = C.face * 0.22 + Math.sin(gfx.t * 0.55) * 0.22;
  if (ctl && ctl.aim) {
    lx = ctl.aim[0];
    ly = ctl.aim[1];
  }
  f.lx += (lx - f.lx) * k;
  f.ly += (ly - f.ly) * k;
  const cl = f.bl > 0 || sim.melt > 0.45;
  let op = cl ? 0.02 : 1;
  if (!cl && C.vy > 330) op = 1.22;
  f.op += (op - f.op) * (1 - Math.pow(1e-9, dt));
  let mo = ctl && ctl.aim ? 0.55 : C.vy < -180 ? 0.45 : C.vy > 380 ? 0.8 : 0;
  f.mo += (mo - f.mo) * k;
  f.tilt += (Math.max(-0.32, Math.min(0.32, C.vx * 0.0009)) - f.tilt) * k;
}
