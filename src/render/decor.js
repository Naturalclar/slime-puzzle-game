import { W, H } from '../sim/constants.js';

/* 鍾乳石・草・根・しだの配置 */
export function placeDecor(gfx, level, sim, index) {
  let s = index * 7919 + 13;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const nz = (x, k) => {
    const a =
      Math.sin(x * 0.013 + k * 3.1 + index) +
      0.6 * Math.sin(x * 0.031 + k * 1.7 + index * 2) +
      0.3 * Math.sin(x * 0.083 + k);
    return a / 1.9;
  };
  const avoid = [];
  for (const g of sim.gates) {
    const o = Object.assign({}, g, { open: 1 }),
      r = sim.gateRect(o);
    avoid.push([
      Math.min(g.x, r.x) - 12,
      Math.min(g.y, r.y) - 12,
      Math.max(g.x, r.x) + g.w + 12,
      Math.max(g.y, r.y) + g.h + 14,
    ]);
  }
  for (const p of sim.plates) avoid.push([p.x - p.w / 2 - 12, p.y - 60, p.x + p.w / 2 + 12, p.y + 30]);
  for (const g of sim.grates) avoid.push([g.x - 14, g.y - 50, g.x + g.w + 14, g.y + g.h + 50]);
  for (const h of sim.hots) avoid.push([h.x - 26, h.y - 60, h.x + h.w + 26, h.y + 60]);
  for (const w of sim.wheels) avoid.push([w.x - w.R - 30, w.y - w.R - 30, w.x + w.R + 30, w.y + w.R + 30]);
  for (const w of level.water || []) avoid.push([w.x, w.y, w.x + w.w, w.y + w.h + 20]);
  if (level.drain) avoid.push([level.drain.x - 170, level.drain.y + 30, level.drain.x + 170, level.drain.y + 260]);
  for (const w of level.wet || []) avoid.push([w[0], w[1], w[2], w[3], 1]);
  const bad = (x, y) => avoid.some(a => x > a[0] && x < a[2] && y > a[1] && y < a[3]);
  const stal = [],
    A = [];
  gfx.tips = [];
  for (let x = -30; x < W + 30; x += 4)
    for (let y = -60; y < H + 30; y += 3) {
      const a = sim.sdf(x, y),
        b = sim.sdf(x, y + 3);
      if (a < 0 && b >= 0) {
        /* 天井 */
        const y0 = y + (3 * -a) / (b - a);
        if (bad(x, y0 + 12)) continue;
        let room = 0;
        while (room < 190 && sim.sdf(x, y0 + 8 + room) > 6) room += 8;
        const nx = sim.sdf(x + 5, y0) - sim.sdf(x - 5, y0);
        if (Math.abs(nx) > 7) continue;
        if (room > 60 && stal.length < 38 && nz(x, 4) > 0.02 && R() < 0.16) {
          const l = Math.min(room * 0.38, 12 + R() * R() * 74),
            w = 4 + l * 0.13 + R() * 4;
          stal.push([x, y0 - 3, w, l]);
          if (l > 26) gfx.tips.push([x, y0 + l]);
        }
        if (room > 60 && nz(x, 9) > 0.34 && R() < 0.22) {
          const n = 3 + ((R() * 6) | 0),
            L0 = Math.min(room * 0.8, 30 + R() * 130),
            bd = (R() - 0.5) * 0.7;
          for (let i = 0; i < n; i++) {
            const l = L0 * (0.35 + 0.65 * R());
            A.push([
              x + (R() - 0.5) * 13,
              y0 - 7,
              Math.PI + (R() - 0.5) * 0.34,
              l,
              (1.0 + R() * 1.5) * (i ? 1 : 1.9),
              1,
              R(),
              bd + (R() - 0.5) * 0.9,
            ]);
          }
        }
      } else if (a >= 0 && b < 0) {
        /* 床 */
        const y0 = y + (3 * a) / (a - b);
        if (bad(x, y0) || y0 > H + 10) continue;
        const nx = sim.sdf(x + 5, y0) - sim.sdf(x - 5, y0);
        if (Math.abs(nx) > 7.5) continue;
        let room = 0;
        while (room < 60 && sim.sdf(x, y0 - 8 - room) > 4) room += 8;
        if (room < 30) continue;
        const g = nz(x, 1);
        if (g > -0.22) {
          const n = g > 0.25 ? 3 : 2;
          for (let i = 0; i < n; i++)
            A.push([
              x + R() * 4,
              y0 + 3,
              (R() - 0.5) * 0.75 + nx * 0.05,
              6 + R() * 9 + Math.max(0, g) * 12,
              1 + R() * 0.9,
              0,
              R(),
              (R() - 0.5) * 1.1,
            ]);
        }
        if (nz(x, 6) > 0.36 && !bad(x - 42, y0) && !bad(x + 42, y0) && R() < 0.16) {
          const n = 2 + ((R() * 6) | 0),
            lean = (R() - 0.5) * 1.5,
            sz = 0.6 + R() * R() * 1.3,
            fan = 0.7 + R() * 1.1;
          for (let i = 0; i < n; i++) {
            const u = n > 1 ? i / (n - 1) - 0.5 : 0,
              a = u * fan * 1.5 + lean * 0.55 + (R() - 0.5) * 0.35;
            A.push([
              x + u * 7,
              y0 + 4,
              a,
              (24 + R() * 30) * sz,
              (4.4 + R() * 3) * (0.7 + 0.4 * sz),
              2,
              R(),
              a * (0.9 + R() * 0.9) + (R() - 0.5) * 0.3,
            ]);
          }
        }
      }
    }
  const gl = gfx.gl;
  gfx.nPlant = Math.min(A.length, 2600);
  gl.bindBuffer(gl.ARRAY_BUFFER, gfx.plBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A.slice(0, 2600).flat()), gl.STATIC_DRAW);
  return stal;
}
