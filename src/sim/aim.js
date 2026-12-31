/* 吐く: 狙った点に届く最小エネルギーの放物線。届かない所は最大速度で方向だけ合わせる */
const SPITMAX = 900;
/* 飛ばした粒にかかる重力 */
export const SPITG = 1250;
export function aimSpit(dx, dy, r) {
  let a = aim0(dx, dy);
  for (let k = 0; k < 4; k++) {
    const l = Math.hypot(a.vx, a.vy) || 1,
      ox = (a.vx / l) * r * 0.55,
      oy = (a.vy / l) * r * 0.55;
    a = aim0(dx - ox, dy - oy);
    a.ox = ox;
    a.oy = oy;
  }
  a.vx *= 1.03;
  a.vy *= 1.01;
  return a;
}
function aim0(dx, dy) {
  const d = Math.hypot(dx, dy),
    up = -dy;
  let v2 = SPITG * (up + d) * 1.1,
    v = Math.sqrt(Math.max(v2, 1));
  v = Math.max(170, Math.min(SPITMAX, v));
  v2 = v * v;
  const ax = Math.abs(dx) + 1e-3,
    disc = v2 * v2 - SPITG * (SPITG * ax * ax + 2 * up * v2),
    th = disc >= 0 ? Math.atan2(v2 + Math.sqrt(disc) * 0.8, SPITG * ax) : Math.atan2(up + d, ax);
  return { vx: Math.cos(th) * v * (dx < 0 ? -1 : 1), vy: -Math.sin(th) * v, ok: disc >= 0 };
}
