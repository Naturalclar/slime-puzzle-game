/* ぬるり — 流体エンジン
 * 粒子法（二重密度緩和: Clavet, Beaudoin, Poulin 2005 を土台に、圧力の積分項で水柱の沈み込みを抑える）
 * ＋ スライムのゲル状態はシェイプマッチング（塑性流動つき）で弾力を出す。
 * DOM に依存しないので、そのまま Node でも動く（自動プレイ検証に使用）。
 *
 * Sim は状態と 1 ステップの順序を持ち、各段の計算は隣のファイルにある。
 * 計算順を変えると挙動が変わり、ステージが解けなくなることがある。
 */
import { W, H, PADX, PADY, CELL, GW, GH, HR, SP, PR, DIP, MAX, MAXP, SUB, SLIME, WATER } from './constants.js';
import { buildSDF } from './terrain.js';
import { neighbors } from './neighbors.js';
import { label } from './components.js';
import { jump, spit } from './control.js';
import { applyForces, applyViscosity, predict } from './forces.js';
import { matchShape } from './shape.js';
import { relaxDensity } from './density.js';
import { updateGadgets } from './gadgets.js';
import { collide } from './collide.js';
import { evaporate, removeGone, judge } from './outcome.js';

export class Sim {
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

  /* 1 サブステップ（1/120 秒）進める */
  step() {
    const S = this,
      dt = SUB,
      { x, y, px, py, vx, vy, contact } = S;
    const n = S.n; /* 途中で湧いた粒は次のステップから動かす */
    S.t += dt;
    neighbors(S);
    if ((((S.t * 120) | 0) & 1) === 0 || !S.comps.length) label(S);
    const M = S.main >= 0 ? S.comps[S.main] : null;
    const melted = S.updateMelt(dt);
    S.trackCore(M, dt);

    const { grounded, float } = jump(S, M, melted, dt);
    spit(S, M, melted);
    applyForces(S, M, { melted, grounded, float }, dt);
    applyViscosity(S, melted);
    predict(S, melted, dt);
    matchShape(S, M, melted);
    relaxDensity(S, melted);
    updateGadgets(S, dt);
    collide(S, dt, melted);

    /* 動いた距離から速度を求め直し、触れている面の摩擦を掛ける */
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

    evaporate(S);
    removeGone(S);
    judge(S, dt);
  }

  /* とけ具合を進め、とけているかを返す */
  updateMelt(dt) {
    const S = this,
      inp = S.input,
      C = S.core;
    S.gelT = inp.melt ? 0 : S.gelT === undefined ? 1 : S.gelT + dt;
    const wasMelt = S.melt > 0.5;
    S.melt += ((inp.melt ? 1 : 0) - S.melt) * (inp.melt ? 0.09 : 0.07);
    const melted = S.melt > 0.5;
    if (melted !== wasMelt) S.events.push({ t: melted ? 'melt' : 'gel', x: C.x, y: C.y });
    return melted;
  }

  /* 本体の位置と速度を core に写す */
  trackCore(M, dt) {
    const C = this.core,
      inp = this.input;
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
  }
}
