/* 地形: ステージの多角形から、なめらかな符号付き距離場（SDF）を作る */
import { PADX, PADY, CELL, GW, GH, DIP } from './constants.js';

function polySD(p, x, y) {
  let d = 1e18,
    s = 1;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ex = p[j][0] - p[i][0],
      ey = p[j][1] - p[i][1],
      wx = x - p[i][0],
      wy = y - p[i][1];
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    const bx = wx - ex * t,
      by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const a = y >= p[i][1],
      b = y < p[j][1],
      c = ex * wy > ey * wx;
    if ((a && b && c) || (!a && !b && !c)) s = -s;
  }
  return s * Math.sqrt(d);
}
function edt1(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}
function edt(mask, w, h, inv) {
  const g = new Float64Array(w * h),
    n = Math.max(w, h);
  for (let i = 0; i < g.length; i++) g[i] = (mask[i] ? 1 : 0) ^ inv ? 0 : 1e12;
  const f = new Float64Array(n),
    d = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
}
function blur(a, w, h, passes) {
  const b = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          l = x ? i - 1 : i,
          r = x < w - 1 ? i + 1 : i;
        b[i] = (a[l] + 2 * a[i] + a[r]) * 0.25;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          u = y ? i - w : i,
          d = y < h - 1 ? i + w : i;
        a[i] = (b[u] + 2 * b[i] + b[d]) * 0.25;
      }
  }
}
/* solids: 多角形 or [x,y,w,h]、holes: くり抜き */
function toPoly(s) {
  return typeof s[0] === 'number'
    ? [
        [s[0], s[1]],
        [s[0] + s[2], s[1]],
        [s[0] + s[2], s[1] + s[3]],
        [s[0], s[1] + s[3]],
      ]
    : s;
}
export function buildSDF(level) {
  const mask = new Uint8Array(GW * GH),
    fill = (poly, v) => {
      poly = toPoly(poly);
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1e9,
        y1 = -1e9;
      for (const [a, b] of poly) {
        x0 = Math.min(x0, a);
        x1 = Math.max(x1, a);
        y0 = Math.min(y0, b);
        y1 = Math.max(y1, b);
      }
      const cx0 = Math.max(0, Math.floor((x0 + PADX) / CELL) - 1),
        cx1 = Math.min(GW - 1, Math.ceil((x1 + PADX) / CELL) + 1),
        cy0 = Math.max(0, Math.floor((y0 + PADY) / CELL) - 1),
        cy1 = Math.min(GH - 1, Math.ceil((y1 + PADY) / CELL) + 1);
      for (let y = cy0; y <= cy1; y++)
        for (let x = cx0; x <= cx1; x++)
          if (polySD(poly, x * CELL - PADX + 1, y * CELL - PADY + 1) < 0) mask[y * GW + x] = v;
    };
  for (const s of level.solids) fill(s, 1);
  const fun = (x, w, y, d, s) =>
    fill(
      [
        [x - w / 2 - s, y - 2],
        [x + w / 2 + s, y - 2],
        [x + w / 2 + s * 0.5, y + d * 0.62],
        [x + w / 2 - 2, y + d],
        [x - w / 2 + 2, y + d],
        [x - w / 2 - s * 0.5, y + d * 0.62],
      ],
      0,
    );
  if (level.drain) fun(level.drain.x, level.drain.w || 84, level.drain.y, DIP, level.drain.s || 110);
  for (const g of level.grates || []) if (g.funnel) fun(g.x + g.w / 2, g.w, g.y, DIP, g.funnel);
  if (level.drain) {
    const D = level.drain,
      w = (D.w || 84) / 2,
      y = D.y,
      b = D.bend || (D.x > 640 ? -1 : 1),
      q = a => a.map(([u, v]) => [D.x + u * b, y + v]);
    fill(
      q([
        [-w, -2],
        [w, -2],
        [w, 74],
        [w + 14, 112],
        [w + 44, 150],
        [w + 84, 176],
        [w + 74, 206],
        [w + 20, 194],
        [w - 30, 168],
        [-w + 10, 128],
        [-w, 84],
      ]),
      0,
    );
  }
  for (const s of level.holes || []) if (!level.drain || Math.abs(s[0] + s[2] / 2 - level.drain.x) > 8) fill(s, 0);
  const o = edt(mask, GW, GH, 0),
    i = edt(mask, GW, GH, 1),
    sd = new Float32Array(GW * GH);
  for (let k = 0; k < sd.length; k++) sd[k] = (mask[k] ? -(i[k] - 0.5) : o[k] - 0.5) * CELL;
  blur(sd, GW, GH, 5);
  roughen(sd, level);
  return sd;
}

/* 地形に自然なうねりを足す。ギミックの近くは設計どおりに保つ */
function vnoise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    h = (a, b) => {
      const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return v - Math.floor(v);
    },
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
}
function roughen(sd, L) {
  if (L.smooth) return;
  const seed = (L.name || 'x').charCodeAt(0) % 97,
    R = [];
  for (const g of L.gates || []) {
    const o = [Math.min(0, g.dx || 0), Math.min(0, g.dy || 0)];
    R.push([g.x + o[0], g.y + o[1], g.x + g.w + Math.max(0, g.dx || 0), g.y + g.h + Math.max(0, g.dy || 0)]);
  }
  for (const p of L.plates || []) R.push([p.x - p.w / 2, p.y - 20, p.x + p.w / 2, p.y + 30]);
  for (const g of L.grates || []) R.push([g.x, g.y, g.x + g.w, g.y + (g.h || 9)]);
  for (const h of L.hots || []) R.push([h.x, h.y - 20, h.x + h.w, h.y + 30]);
  for (const w of L.wheels || []) R.push([w.x - 80, w.y - 80, w.x + 80, w.y + 80]);
  if (L.drain) R.push([L.drain.x - 60, L.drain.y - 10, L.drain.x + 60, L.drain.y + 60]);
  const src = Float32Array.from(sd);
  for (let j = 1; j < GH - 1; j++)
    for (let i = 1; i < GW - 1; i++) {
      const k = j * GW + i,
        d = src[k];
      if (d > 46 || d < -46) continue;
      const x = i * CELL - PADX + 1,
        y = j * CELL - PADY + 1;
      let near = 1e9;
      for (const r of R) {
        const dx = Math.max(r[0] - x, 0, x - r[2]),
          dy = Math.max(r[1] - y, 0, y - r[3]);
        near = Math.min(near, Math.hypot(dx, dy));
      }
      const m = Math.max(0, Math.min(1, (near - 14) / 70));
      if (m <= 0) continue;
      const ny = (src[k + GW] - src[k - GW]) / (2 * CELL),
        up = Math.max(0, -ny),
        amp = (1 - up) * 24 + up * 7;
      const n =
        vnoise(x * 0.012 + seed, y * 0.012 + seed * 1.7) * 0.62 + vnoise(x * 0.031 + 9 + seed, y * 0.031) * 0.38 - 0.5;
      const f = 1 - Math.abs(d) / 46;
      sd[k] = d + n * amp * m * Math.min(1, f * 1.6);
    }
  blur(sd, GW, GH, 2);
}
