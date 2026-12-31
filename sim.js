/* ぬるり — 流体エンジン
 * 粒子法（二重密度緩和: Clavet, Beaudoin, Poulin 2005 を土台に、圧力の積分項で水柱の沈み込みを抑える）
 * ＋ スライムのゲル状態はシェイプマッチング（塑性流動つき）で弾力を出す。
 * DOM に依存しないので、そのまま Node でも動く（自動プレイ検証に使用）。
 */
(function (root) {
  'use strict';

  const W = 1280,
    H = 720;
  const PADX = 40,
    PADY = 80,
    CELL = 2;
  const GW = (W + PADX * 2) / CELL,
    GH = (H + PADY * 2) / CELL;
  const HR = 13,
    SP = 5.5,
    RHO0 = 2.55,
    PR = 3.0;
  const DIP = 16,
    MAX = 4000,
    MAXP = MAX * 22;
  const SUB = 1 / 120;
  const SLIME = 0,
    WATER = 1;

  /* ---------- 地形 ---------- */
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
  function buildSDF(level) {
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

  const KN = { kP: 1.6, kI: 0, kN: 2.0, dec: 0.99, rel: 0.55 };
  /* ---------- 本体 ---------- */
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
          vnoise(x * 0.012 + seed, y * 0.012 + seed * 1.7) * 0.62 +
          vnoise(x * 0.031 + 9 + seed, y * 0.031) * 0.38 -
          0.5;
        const f = 1 - Math.abs(d) / 46;
        sd[k] = d + n * amp * m * Math.min(1, f * 1.6);
      }
    blur(sd, GW, GH, 2);
  }
  class Sim {
    constructor(level, opt) {
      opt = opt || {};
      this.level = level;
      this.sd = opt.sdf || buildSDF(level);
      this.n = 0;
      this.t = 0;
      this.events = [];
      for (const k of [
        'x',
        'y',
        'px',
        'py',
        'vx',
        'vy',
        'rho',
        'rhn',
        'P',
        'qx',
        'qy',
        'wet',
        'contact',
        'age',
        'stray',
        'ax',
        'ay',
        'cnt',
        'hx',
        'hy',
      ])
        this[k] = new Float32Array(MAX);
      for (const k of ['type', 'own', 'gnd', 'home', 'slick']) this[k] = new Uint8Array(MAX);
      this.fresh = new Int16Array(MAX);
      this.comp = new Int32Array(MAX);
      this.bub = new Uint8Array(MAX);
      this.cs = null;
      this.pi = new Int32Array(MAXP);
      this.pj = new Int32Array(MAXP);
      this.pq = new Float32Array(MAXP);
      this.pnx = new Float32Array(MAXP);
      this.pny = new Float32Array(MAXP);
      this.np = 0;
      this.gcw = Math.ceil((W + 2 * PADX) / HR) + 1;
      this.gch = Math.ceil((H + 2 * PADY) / HR) + 1;
      this.cell = new Int32Array(this.gcw * this.gch + 1);
      this.order = new Int32Array(MAX);
      this.cidx = new Int32Array(MAX);
      this.input = { mx: 0, jump: false, melt: false, spit: null };
      this.core = { x: 0, y: 0, vx: 0, vy: 0, n: 0, r: 40, ang: 0, ground: 0, squash: 0, face: 1, wet: 0 };
      this.melt = 0;
      this.delivered = 0;
      this.lost = 0;
      this.done = false;
      this.failed = false;
      this.jumpBuf = 0;
      this.coyote = 0;
      this.airT = 0;
      this.comps = [];
      this.finishT = 0;
      this.jumpT = 0;
      this.seed = 7;
      /* ギミック */
      const L = level;
      this.gates = (L.gates || []).map(g => Object.assign({ open: 0, target: 0, speed: 1.2, vx: 0, vy: 0 }, g));
      this.plates = (L.plates || []).map(p => Object.assign({ load: 0, press: 0, on: false, w: 84 }, p));
      this.grates = (L.grates || []).map(g => Object.assign({ h: 9 }, g, g.funnel ? { y: g.y + DIP } : {}));
      this.wheels = (L.wheels || []).map(w => Object.assign({ a: 0.3, w: 0, R: 58, turn: 0, need: 9, blades: 6 }, w));
      this.beams = (L.beams || []).map(b => Object.assign({ a: b.a0 || 0, w: 0, max: 0.38, len: 150, thick: 7 }, b));
      this.hots = (L.hots || []).map(h => Object.assign({ heat: 1, cap: 90 }, h));
      this.springs = (L.springs || []).map(s =>
        Object.assign({ acc: 0, given: 0, rate: 120, total: 900, vx: 0, vy: 60, w: 26, on: !s.gate }, s),
      );
      this.drain = L.drain ? Object.assign({ w: 84, need: 100, glow: 0, open: 0, near: 0 }, L.drain) : null;
      if (this.drain)
        this.grates.push({
          x: this.drain.x - this.drain.w / 2,
          y: this.drain.y + DIP,
          w: this.drain.w,
          h: 9,
          drain: true,
        });
      /* 初期流体 */
      for (const w of L.water || []) this.fillRect(w, WATER);
      if (L.start) this.blob(L.start.x, L.start.y, L.start.n || 240, 1);
      for (const w of L.wild || []) this.blob(w.x, w.y, w.n, 0);
      this.total = 0;
      for (let i = 0; i < this.n; i++) if (this.type[i] === SLIME) this.total++;
      this.n0 = L.start ? L.start.n || 240 : 240;
      if (L.start) {
        this.core.x = L.start.x;
        this.core.y = L.start.y;
        this.core.n = L.start.n || 240;
        this.core.face = L.start.face || 1;
      }
    }
    /* 題字用: 点群をその場に留まる流体として加える */
    addAnchored(pts) {
      this.anchor = true;
      this.hx0 = this.hx0 || new Float32Array(MAX);
      this.hy0 = this.hy0 || new Float32Array(MAX);
      for (const p of pts) {
        const i = this.add(p[0], p[1] - (p[2] || 0), SLIME, 0);
        if (i < 0) break;
        this.home[i] = 1;
        this.hx0[i] = p[0];
        this.hy0[i] = p[1];
      }
    }
    rnd() {
      this.seed = (this.seed * 16807) % 2147483647;
      return this.seed / 2147483647;
    }
    add(x, y, type, own) {
      if (this.n >= MAX) return -1;
      const i = this.n++;
      this.x[i] = this.px[i] = x;
      this.y[i] = this.py[i] = y;
      this.vx[i] = this.vy[i] = 0;
      this.type[i] = type;
      this.own[i] = own || 0;
      this.P[i] = 0;
      this.fresh[i] = 0;
      this.stray[i] = 0;
      this.age[i] = 0;
      this.wet[i] = 0;
      this.contact[i] = 0;
      this.gnd[i] = 0;
      this.home[i] = 0;
      this.comp[i] = -1;
      this.bub[i] = this.rnd() < 0.075 ? 1 + ((this.rnd() * 250) | 0) : 0;
      return i;
    }
    remove(i) {
      if (this.hx0) {
        this.hx0[i] = this.hx0[this.n - 1];
        this.hy0[i] = this.hy0[this.n - 1];
      }
      const l = --this.n;
      if (i === l) return;
      for (const k of [
        'x',
        'y',
        'px',
        'py',
        'vx',
        'vy',
        'P',
        'qx',
        'qy',
        'wet',
        'contact',
        'age',
        'stray',
        'hx',
        'hy',
        'type',
        'own',
        'gnd',
        'home',
        'fresh',
        'comp',
        'bub',
      ])
        this[k][i] = this[k][l];
    }
    blob(cx, cy, n, own) {
      const pts = [],
        R = Math.sqrt((n * SP * SP * 0.87) / Math.PI) + SP * 2;
      for (let j = -30; j <= 30; j++)
        for (let i = -30; i <= 30; i++) {
          const x = (i + (j & 1) * 0.5) * SP,
            y = j * SP * 0.87;
          if (x * x + y * y < R * R * 2) pts.push([x, y]);
        }
      pts.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
      for (const p of pts.slice(0, n)) this.add(cx + p[0], cy + p[1], SLIME, own);
    }
    fillRect(r, type) {
      let c = 0;
      for (let y = r.y; y < r.y + r.h; y += SP * 0.87, c++)
        for (let x = r.x + (c & 1) * SP * 0.5; x < r.x + r.w; x += SP)
          if (this.sdf(x, y) > PR + 1) this.add(x + this.rnd() * 0.3, y, type, 0);
    }
    sdf(x, y) {
      let gx = (x + PADX) / CELL - 0.5,
        gy = (y + PADY) / CELL - 0.5;
      gx = gx < 0 ? 0 : gx > GW - 1.001 ? GW - 1.001 : gx;
      gy = gy < 0 ? 0 : gy > GH - 1.001 ? GH - 1.001 : gy;
      const ix = gx | 0,
        iy = gy | 0,
        fx = gx - ix,
        fy = gy - iy,
        i = iy * GW + ix,
        s = this.sd;
      return (s[i] * (1 - fx) + s[i + 1] * fx) * (1 - fy) + (s[i + GW] * (1 - fx) + s[i + GW + 1] * fx) * fy;
    }
    gateRect(g) {
      /* 開き量に応じた現在位置 */
      return { x: g.x + (g.dx || 0) * g.open, y: g.y + (g.dy || 0) * g.open, w: g.w, h: g.h };
    }

    neighbors() {
      const { x, y, n, cell, order, cidx, gcw, gch, pi, pj, pq, pnx, pny } = this;
      cell.fill(0);
      for (let i = 0; i < n; i++) {
        let cx = ((x[i] + PADX) / HR) | 0,
          cy = ((y[i] + PADY) / HR) | 0;
        cx = cx < 0 ? 0 : cx >= gcw ? gcw - 1 : cx;
        cy = cy < 0 ? 0 : cy >= gch ? gch - 1 : cy;
        const c = cy * gcw + cx;
        cidx[i] = c;
        cell[c + 1]++;
      }
      for (let c = 0; c < gcw * gch; c++) cell[c + 1] += cell[c];
      const pos = this._pos || (this._pos = new Int32Array(gcw * gch + 1));
      pos.set(cell);
      for (let i = 0; i < n; i++) order[pos[cidx[i]]++] = i;
      let m = 0;
      const H2 = HR * HR;
      for (let cy = 0; cy < gch; cy++)
        for (let cx = 0; cx < gcw; cx++) {
          const c = cy * gcw + cx,
            a0 = cell[c],
            a1 = cell[c + 1];
          if (a0 === a1) continue;
          for (let k = 0; k < 5; k++) {
            const ox = k === 0 ? 0 : k === 1 ? 1 : k - 3,
              oy = k < 2 ? 0 : 1;
            const nx = cx + ox,
              ny = cy + oy;
            if (nx < 0 || nx >= gcw || ny >= gch) continue;
            const d = ny * gcw + nx,
              b0 = cell[d],
              b1 = cell[d + 1];
            for (let a = a0; a < a1; a++) {
              const i = order[a],
                xi = x[i],
                yi = y[i];
              for (let b = k === 0 ? a + 1 : b0; b < b1; b++) {
                const j = order[b],
                  dx = x[j] - xi,
                  dy = y[j] - yi,
                  r2 = dx * dx + dy * dy;
                if (r2 < H2 && m < MAXP) {
                  const r = Math.sqrt(r2) + 1e-6;
                  pi[m] = i;
                  pj[m] = j;
                  pq[m] = 1 - r / HR;
                  pnx[m] = dx / r;
                  pny[m] = dy / r;
                  m++;
                }
              }
            }
          }
        }
      this.np = m;
    }

    /* 連結成分と、プレイヤー本体の判定 */
    label() {
      const S = this;
      const { n, type, comp, own, pi, pj, pq, np, x, y, vx, vy, fresh, stray } = this;
      const uf = this._uf || (this._uf = new Int32Array(MAX));
      for (let i = 0; i < n; i++) uf[i] = i;
      const find = a => {
        while (uf[a] !== a) {
          uf[a] = uf[uf[a]];
          a = uf[a];
        }
        return a;
      };
      for (let k = 0; k < np; k++) {
        const i = pi[k],
          j = pj[k];
        if (type[i] || type[j] || pq[k] < 0.16 || S.home[i] !== S.home[j] || (S.level.pool && own[i] !== own[j]))
          continue;
        if (fresh[i] > 0 !== fresh[j] > 0) continue;
        const a = find(i),
          b = find(j);
        if (a !== b) uf[a] = b;
      }
      const map = new Map(),
        comps = [];
      for (let i = 0; i < n; i++) {
        if (type[i]) {
          comp[i] = -1;
          continue;
        }
        const r = find(i);
        let c = map.get(r);
        if (c === undefined) {
          c = comps.length;
          map.set(r, c);
          comps.push({
            n: 0,
            own: 0,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            wet: 0,
            main: false,
            fresh: fresh[i] > 0,
            anchor: this.home[i],
          });
        }
        const C = comps[c];
        comp[i] = c;
        C.n++;
        C.own += own[i];
        C.x += x[i];
        C.y += y[i];
        C.vx += vx[i];
        C.vy += vy[i];
        C.wet += this.wet[i];
        C.xx = (C.xx || 0) + x[i] * x[i];
        C.yy = (C.yy || 0) + y[i] * y[i];
      }
      let main = -1;
      for (let c = 0; c < comps.length; c++) {
        const C = comps[c];
        C.x /= C.n;
        C.y /= C.n;
        C.asp = Math.sqrt((Math.max(0, C.xx / C.n - C.x * C.x) + 4) / (Math.max(0, C.yy / C.n - C.y * C.y) + 4));
        C.vx /= C.n;
        C.vy /= C.n;
        C.wet /= C.n;
        C.r = Math.sqrt((C.n * SP * SP * 0.87) / Math.PI);
        C.sub = Math.min(1, (C.wet * C.r) / 5.2);
        if (C.own && (main < 0 || C.own > comps[main].own)) main = c;
      }
      this.comps = comps;
      this.main = main;
      let gained = 0;
      if (main >= 0) {
        const M = comps[main];
        M.main = true;
        const melting = this.input.melt;
        for (let i = 0; i < n; i++) {
          if (type[i]) continue;
          if (comp[i] === main) {
            if (!own[i]) {
              if (S.level.pool) continue;
              own[i] = 1;
              gained++;
              this.qx[i] = x[i] - M.x;
              this.qy[i] = y[i] - M.y;
            }
            stray[i] = 0;
          } else if (own[i] && !melting) {
            stray[i] += 1;
            if (stray[i] > 200) {
              own[i] = 0;
              stray[i] = 0;
            }
          }
        }
        if (gained >= 6) this.events.push({ t: 'absorb', n: gained, x: M.x, y: M.y });
      }
    }

    step() {
      /* 1/120 秒 */
      const S = this,
        { x, y, px, py, vx, vy, type, own, rho, rhn, P, pi, pj, pq, pnx, pny, wet, contact, fresh } = S,
        inp = S.input,
        dt = SUB;
      S.t += dt;
      let n = S.n;
      S.neighbors();
      let np = S.np;
      if ((((S.t * 120) | 0) & 1) === 0 || !S.comps.length) S.label();
      const C = S.core,
        comps = S.comps,
        M = S.main >= 0 ? comps[S.main] : null;
      S.gelT = inp.melt ? 0 : S.gelT === undefined ? 1 : S.gelT + dt;
      const wasMelt = S.melt > 0.5;
      S.melt += ((inp.melt ? 1 : 0) - S.melt) * (inp.melt ? 0.09 : 0.07);
      const melted = S.melt > 0.5;
      if (melted !== wasMelt) S.events.push({ t: melted ? 'melt' : 'gel', x: C.x, y: C.y });
      if (M) {
        const k = 0.22;
        C.vx = M.vx;
        C.vy = M.vy;
        C.x += M.vx * dt + (M.x - C.x) * k;
        C.y += M.vy * dt + (M.y - C.y) * k;
        C.n = M.n;
        C.r += (M.r - C.r) * 0.08;
        C.wet = M.sub;
        if (Math.abs(inp.mx) > 0.2) C.face = inp.mx > 0 ? 1 : -1;
      } else C.n = 0;

      /* 接地 */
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
      /* 吐く */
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

      /* 外力 */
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
      /* 粘性 */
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
      /* 予測 */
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
      /* シェイプマッチング（ぷるぷる） */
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
          b = 0,
          sxx = 1,
          syy = 1;
        for (let i = 0; i < n; i++)
          if (S.comp[i] === S.main && !type[i]) {
            const dx = x[i] - cx,
              dy = y[i] - cy,
              ex = S.qx[i] - qx,
              ey = S.qy[i] - qy;
            a += dx * ex + dy * ey;
            b += dy * ex - dx * ey;
            sxx += dx * dx;
            syy += dy * dy;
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

      /* 二重密度緩和（2反復） */
      for (let it = 0; it < 2; it++) {
        if (it)
          for (let k = 0; k < np; k++) {
            const i = pi[k],
              j = pj[k],
              dx = x[j] - x[i],
              dy = y[j] - y[i],
              r = Math.sqrt(dx * dx + dy * dy) + 1e-6;
            pq[k] = r < HR ? 1 - r / HR : 0;
            pnx[k] = dx / r;
            pny[k] = dy / r;
          }
        for (let i = 0; i < n; i++) {
          rho[i] = 0;
          rhn[i] = 0;
          if (!it) {
            S.ax[i] = 0;
            S.cnt[i] = 0;
          }
        }
        for (let k = 0; k < np; k++) {
          const i = pi[k],
            j = pj[k],
            q = pq[k],
            q2 = q * q;
          rho[i] += q2;
          rho[j] += q2;
          rhn[i] += q2 * q;
          rhn[j] += q2 * q;
          if (!it) {
            S.cnt[i]++;
            S.cnt[j]++;
            if (type[i] !== type[j]) {
              S.ax[i]++;
              S.ax[j]++;
            }
          }
        }
        const { kP, kI, kN, dec, rel } = KN;
        for (let i = 0; i < n; i++) {
          const e = rho[i] - RHO0;
          let p = P[i] * (e < -0.5 ? 0.9 : dec) + kI * e;
          if (p < 0) p = 0;
          else if (p > 6) p = 6;
          P[i] = p;
          const att = type[i] ? 0.16 : own[i] && melted ? 0.16 : 0.3;
          rho[i] = p + (e > 0 ? kP * e : att * kP * e);
          rhn[i] *= kN;
        }
        for (let k = 0; k < np; k++) {
          const q = pq[k];
          if (q <= 0) continue;
          const i = pi[k],
            j = pj[k];
          let p = rho[i] + rho[j];
          if (type[i] !== type[j] && p < 0) p = 0;
          const D = 0.25 * q * (p + (rhn[i] + rhn[j]) * q) * rel,
            dx = D * pnx[k],
            dy = D * pny[k];
          x[i] -= dx;
          y[i] -= dy;
          x[j] += dx;
          y[j] += dy;
        }
      }
      for (let i = 0; i < n; i++) wet[i] += ((type[i] ? 0 : S.cnt[i] ? S.ax[i] / S.cnt[i] : 0) - wet[i]) * 0.08;

      S.gadgets(dt, melted);
      S.collide(dt, melted);

      /* 速度更新 */
      const inv = 1 / dt;
      for (let i = 0; i < n; i++) {
        vx[i] = (x[i] - px[i]) * inv;
        vy[i] = (y[i] - py[i]) * inv;
        if (contact[i] > 0) {
          const f = contact[i];
          const tx_ = -S.hy[i],
            ty_ = S.hx[i],
            vt = vx[i] * tx_ + vy[i] * ty_;
          vx[i] -= vt * f * tx_;
          vy[i] -= vt * f * ty_;
        }
      }
      S.after(dt, melted);
    }

    collide(dt, melted) {
      const S = this,
        { x, y, type, own, contact, gnd, hx, hy } = S,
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
          const pX = S.px[i],
            pY = S.py[i];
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
      for (const w of S.wheels) S.rotor(w, dt, w.blades, 12, w.R, 4.5);
      for (const b of S.beams) S.rotor(b, dt, 2, 0, b.len / 2, b.thick);
    }
    rotor(w, dt, blades, r0, R, th) {
      const S = this,
        { x, y, n, type } = S;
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

    gadgets(dt, melted) {
      const S = this;
      const setGate = (id, v) => {
        for (const g of S.gates)
          if (g.id === id) {
            g.cnt += v;
            const t = Math.min(1, g.cnt / (g.count || 1));
            if (g.count && t < 1) continue;
            g.target = Math.max(g.target, t);
            if (g.count) g.auto = 1;
          }
      };
      for (const g of S.gates) {
        g.target = g.auto || 0;
        g.cnt = 0;
      }
      for (const p of S.plates) {
        let load = (p.wn || 0) * (p.wk || 2.2);
        if (p.touch) for (const c of p.touch) if (S.comps[c]) load += S.comps[c].n;
        p.load += (load - p.load) * 0.06;
        const was = p.on;
        const goal = Math.min(1, p.load / p.need);
        p.press += (goal - p.press) * 0.12;
        if (p.load >= p.need * 0.97) p.on = true;
        else if (p.load < p.need * 0.8 && !p.latch) p.on = false;
        if (p.on !== was) S.events.push({ t: p.on ? 'plateOn' : 'plateOff', x: p.x, y: p.y });
        if (p.on) setGate(p.gate, 1);
      }
      for (const w of S.wheels) {
        w.w += (w.tq || 0) * 0.000028;
        w.w *= 0.994;
        w.w = Math.max(-7, Math.min(7, w.w));
        w.a += w.w * dt;
        const pt = w.turn;
        w.turn = Math.min(w.need, w.turn + Math.abs(w.w) * dt * (Math.abs(w.w) > 0.25 ? 1 : 0));
        if (Math.floor(pt * 1.9) !== Math.floor(w.turn * 1.9))
          S.events.push({ t: 'tick', x: w.x, y: w.y, k: w.turn / w.need });
        if (pt < w.need && w.turn >= w.need) S.events.push({ t: 'plateOn', x: w.x, y: w.y });
        setGate(w.gate, w.turn / w.need);
      }
      for (const b of S.beams) {
        b.w += (b.tq || 0) * 0.0000165 - b.a * (b.back || 0.02);
        b.w *= 0.985;
        b.a += b.w * dt;
        if (b.a > b.max) {
          b.a = b.max;
          b.w *= -0.2;
        }
        if (b.a < -b.max) {
          b.a = -b.max;
          b.w *= -0.2;
        }
      }
      for (const g of S.gates) {
        const o = g.open,
          sp = (g.target > g.open ? g.speed : g.close || 0.35) * dt;
        g.open += Math.max(-sp, Math.min(sp, g.target - g.open));
        const mv = Math.abs(g.open - o) > 1e-5;
        if (mv && !g.mv) S.events.push({ t: 'gate', x: g.x + g.w / 2, y: g.y });
        g.mv = mv;
      }
      for (const s of S.springs) {
        s.on =
          !s.gate ||
          S.gates.some(g => g.id === s.gate && g.open > 0.5) ||
          S.plates.some(p => p.gate === s.gate && p.on);
        if (!s.on || s.given >= s.total) continue;
        s.acc += s.rate * dt;
        while (s.acc >= 1 && s.given < s.total) {
          s.acc--;
          s.given++;
          const i = S.add(s.x + (S.rnd() - 0.5) * s.w, s.y + (S.rnd() - 0.5) * 4, WATER, 0);
          if (i >= 0) {
            S.vx[i] = s.vx + (S.rnd() - 0.5) * 20;
            S.vy[i] = s.vy;
          }
        }
      }
      const D = S.drain;
      if (D) {
        D.touch = Math.max(0, (D.touch || 0) - 1);
        const near = D.touch > 0;
        D.near += ((near ? 1 : 0) - D.near) * 0.08;
        const ok = S.core.n + S.delivered >= D.need;
        D.ok = ok;
        const want = ok && (near || S.delivered > 0) ? 1 : 0;
        if (want && D.open < 0.5 && D.open + 0.03 >= 0.5) S.events.push({ t: 'drain', x: D.x, y: D.y });
        D.open += Math.max(-0.03, Math.min(0.03, want - D.open));
      }
    }

    after(dt, melted) {
      const S = this,
        { x, y, vx, vy, type, own } = S;
      /* 焼け石 */
      for (const h of S.hots)
        if (h.heat > 0)
          for (let i = S.n - 1; i >= 0; i--) {
            if (x[i] < h.x || x[i] > h.x + h.w || y[i] < h.y - 9 || y[i] > h.y + h.h) continue;
            if (type[i]) {
              if (S.rnd() < 0.1) {
                h.heat -= 1 / h.cap;
                S.events.push({ t: 'steam', x: x[i], y: y[i], w: 1 });
                S.remove(i);
              } else vy[i] -= 30 * S.rnd();
            } else if (own[i] && !S.burn && ((S.burn = 30), false)) {
            } else if (((S.burn = own[i] ? 30 : S.burn), S.rnd() < 0.085)) {
              S.events.push({ t: 'steam', x: x[i], y: y[i], w: 0 });
              S.lost++;
              S.remove(i);
            }
            if (h.heat <= 0) {
              h.heat = 0;
              S.events.push({ t: 'cooled', x: h.x + h.w / 2, y: h.y });
              break;
            }
          }
      const D = S.drain;
      for (let i = S.n - 1; i >= 0; i--) {
        if (!(x[i] === x[i])) {
          S.remove(i);
          continue;
        }
        if (D && !type[i] && Math.abs(x[i] - D.x) < D.w / 2 + 14 && y[i] > D.y + 56) {
          S.delivered++;
          if (S.delivered % 6 === 0) S.events.push({ t: 'deliver', x: x[i], y: y[i], k: S.delivered / S.total });
          S.remove(i);
          continue;
        }
        if (D && type[i] && Math.abs(x[i] - D.x) < D.w / 2 + 20 && y[i] > D.y + 90) {
          S.remove(i);
          continue;
        }
        if (y[i] > H + 40 || x[i] < -34 || x[i] > W + 34) {
          if (!type[i]) {
            S.lost++;
          }
          S.remove(i);
        }
      }
      if (D && S.delivered > 0 && !S.done) {
        let act = 0;
        for (let i = 0; i < S.n; i++) if (own[i]) act++;
        const quiet = S.delivered === S._dl;
        S._dl = S.delivered;
        S.finishT =
          (act < 8 || (act < 62 && S.delivered >= D.need && !D.touch)) &&
          quiet &&
          !(act >= 12 && (S.input.mx || S.input.melt))
            ? S.finishT + dt / (act >= 12 ? 2.6 : 1)
            : Math.max(0, S.finishT - dt);
        if ((act === 0 && S.finishT > 0.25) || S.finishT > 1.3) {
          S.done = true;
          S.events.push({ t: 'clear' });
        }
      }
      if (!S.done && !S.failed && S.level.start && S.core.n < 10 && S.delivered === 0 && S.t > 1) {
        S.failed = true;
        S.events.push({ t: 'fail' });
      }
    }
  }

  /* 吐く: 狙った点に届く最小エネルギーの放物線。届かない所は最大速度で方向だけ合わせる */
  const SPITMAX = 900,
    SPITG = 1250;
  function aimSpit(dx, dy, r) {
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
  const API = {
    aimSpit,
    SPITG,
    SPITMAX,
    Sim,
    buildSDF,
    W,
    H,
    PADX,
    PADY,
    CELL,
    GW,
    GH,
    SP,
    HR,
    SUB,
    MAX,
    SLIME,
    WATER,
    toPoly,
    KN,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.NURURI = Object.assign(root.NURURI || {}, API);
})(typeof self !== 'undefined' ? self : this);
