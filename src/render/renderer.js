/* 描画の本体: WebGL2 の資源・カメラ・1 フレームの順序を持つ。各段の中身は隣のファイルにある */
import { W, H, MAX, SUB } from '../sim/constants.js';
import * as SH from '../shaders/index.js';
import { compile } from './program.js';
import { bake } from './bake.js';
import { emit, tickParticles } from './particles.js';
import { tickFace } from './face.js';
import { drawScene, drawGadgets, drawPlants, drawField, composeFluid, drawParticles, finish } from './passes.js';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: !!window.NURURI_KEEP,
    }));
    if (!gl) throw new Error('webgl2');
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('EXT_float_blend');
    gl.getExtension('OES_texture_float_linear');
    const mk = (v, f, n) => compile(gl, v, f, n);
    const P = (this.P = {});
    const fs = SH.FS_VERT;
    P.vis = mk(fs, SH.BAKE_VIS, 'vis');
    P.bg = mk(fs, SH.BAKE_BG, 'bg');
    P.mid = mk(fs, SH.BAKE_MID, 'mid');
    P.fg = mk(fs, SH.BAKE_FG, 'fg');
    P.scene = mk(fs, SH.SCENE, 'scene');
    P.plant = mk(SH.PLANT_V, SH.PLANT_F, 'plant');
    P.gad = mk(SH.GADGET_V, SH.GADGET_F, 'gad');
    P.splat = mk(SH.SPLAT_V, SH.SPLAT_F, 'splat');
    P.blur = mk(fs, SH.BLUR, 'blur');
    P.mask = mk(fs, SH.MASK, 'mask');
    P.fluid = mk(fs, SH.FLUID, 'fluid');
    P.fx = mk(SH.FX_V, SH.FX_F, 'fx');
    P.bright = mk(fs, SH.BRIGHT, 'bright');
    P.final = mk(fs, SH.FINAL, 'final');
    P.copy = mk(fs, SH.COPY, 'copy');
    this.vao0 = gl.createVertexArray();
    this.fxBuf = gl.createBuffer();
    this.fxVao = gl.createVertexArray();
    gl.bindVertexArray(this.fxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    this.spBuf = gl.createBuffer();
    this.spVao = gl.createVertexArray();
    gl.bindVertexArray(this.spVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    this.plBuf = gl.createBuffer();
    this.plVao = gl.createVertexArray();
    gl.bindVertexArray(this.plVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.plBuf);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    this.fxA = new Float32Array(1400 * 8);
    this.spA = new Float32Array(MAX * 5);
    this.nPlant = 0;
    this.quality = 1;
    this.cam = { x: W / 2, y: H / 2, z: 1 };
    this.view = [0, 0, W, H];
    this.iris = [0.5, 0.5, 1, 0];
    this.fade = 1;
    this.t = 0;
    this.fx = [];
    this.motes = [];
    for (let i = 0; i < 90; i++)
      this.motes.push({ x: Math.random(), y: Math.random(), s: Math.random(), p: Math.random() * 6.28 });
    this.face = { bl: 0, next: 2, lx: 0, ly: 0, op: 1, mo: 0, tilt: 0, sq: 0 };
    this.size();
  }
  tex(w, h, kind, filt) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (kind === 'hdr' && this.hdr) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    else gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    const f = filt || gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, fb, w, h };
  }
  free(o) {
    if (o) {
      this.gl.deleteTexture(o.t);
      this.gl.deleteFramebuffer(o.fb);
    }
  }
  size() {
    const cw = this.cv.clientWidth || 1280,
      ch = this.cv.clientHeight || 720,
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    let s = dpr * this.quality;
    const px = cw * ch * s * s,
      cap = 2560 * 1440;
    if (px > cap) s *= Math.sqrt(cap / px);
    const w = Math.max(320, Math.round(cw * s)),
      h = Math.max(180, Math.round(ch * s));
    if (this.w === w && this.h === h) return false;
    this.w = w;
    this.h = h;
    this.cv.width = w;
    this.cv.height = h;
    for (const k of ['sc', 'out', 'fld', 'fl2', 'vel', 'msk', 'b1', 'b1t', 'b2', 'b2t', 'br', 'brt', 'bs', 'bst'])
      this.free(this[k]);
    const h2 = (a, b) => Math.max(4, Math.round(a / b));
    this.sc = this.tex(w, h, 'hdr');
    this.out = this.tex(w, h, 'hdr');
    const f = this.h > 1000 ? 2.4 : 1.6;
    this.fld = this.tex(h2(w, f), h2(h, f), 'hdr');
    this.fl2 = this.tex(h2(w, f), h2(h, f), 'hdr');
    this.vel = this.tex(h2(w, f), h2(h, f), 'hdr');
    /* 場と流速を一度に描くための、出力が二つある描画先 */
    {
      const g = this.gl;
      g.bindFramebuffer(g.FRAMEBUFFER, this.fld.fb);
      this.mrt = g.createFramebuffer();
      g.bindFramebuffer(g.FRAMEBUFFER, this.mrt);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.fld.t, 0);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, this.vel.t, 0);
      g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    }
    const mw = Math.round((300 * w) / h),
      mh = 300;
    this.msk = this.tex(mw, mh, 'hdr');
    this.b1 = this.tex(mw, mh, 'hdr');
    this.b1t = this.tex(mw, mh, 'hdr');
    this.b2 = this.tex(mw >> 1, mh >> 1, 'hdr');
    this.b2t = this.tex(mw >> 1, mh >> 1, 'hdr');
    this.br = this.tex(h2(w, 4), h2(h, 4), 'hdr');
    this.brt = this.tex(h2(w, 4), h2(h, 4), 'hdr');
    this.bs = this.tex(h2(w, 14), h2(h, 14), 'hdr');
    this.bst = this.tex(h2(w, 14), h2(h, 14), 'hdr');
    return true;
  }
  use(p, dst, view) {
    const gl = this.gl;
    gl.useProgram(p.p);
    this.cur = p;
    this.unit = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : this.w, dst ? dst.h : this.h);
    if (p.u.uView && view) gl.uniform4fv(p.u.uView, view);
    if (p.u.uT) gl.uniform1f(p.u.uT, this.t % 3600);
    const m = this.mood;
    if (m) {
      const s = (k, v) => p.u[k] && gl.uniform3fv(p.u[k], v);
      s('uSun', m.sun);
      s('uAmbT', m.ambT);
      s('uAmbB', m.ambB);
      s('uRockA', m.ra);
      s('uRockB', m.rb);
      s('uMoss', m.moss);
      s('uFog', m.fog);
      s('uFogB', m.fogB);
      s('uGoal', m.goal);
    }
    if (this.light && p.u.uLight) gl.uniform2fv(p.u.uLight, this.light);
    if (this.ocu && p.u.uOcu) gl.uniform2fv(p.u.uOcu, this.ocu);
    if (p.u.uSeed) gl.uniform1f(p.u.uSeed, this.seed || 0);
    if (p.u.uSdf && this.sdfT) this.bind('uSdf', this.sdfT);
  }
  bind(n, t) {
    const gl = this.gl,
      u = this.cur.u[n];
    if (!u) return;
    gl.activeTexture(gl.TEXTURE0 + this.unit);
    gl.bindTexture(gl.TEXTURE_2D, t.t || t);
    gl.uniform1i(u, this.unit++);
  }
  f(n, ...v) {
    const u = this.cur.u[n];
    if (u) this.gl['uniform' + v.length + 'f'](u, ...v);
  }
  tri() {
    this.gl.bindVertexArray(this.vao0);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  /* ステージの背景と岩を焼く。重いので小分けに yield するジェネレータ */
  *load(level, sim, index) {
    yield* bake(this, level, sim, index);
  }

  /* エンジンの出来事（着地・蒸気など）に粒を出す */
  event(e, sim) {
    emit(this, e, sim);
  }

  /* 粒と表情を進める */
  tick(dt, sim, ctl) {
    this.t += dt;
    tickParticles(this, dt, sim);
    tickFace(this, dt, sim, ctl);
  }

  camera(sim, dt, aspect, aim) {
    this.look = (this.look || 0) + ((aim ? aim[0] : 0) - (this.look || 0)) * (1 - Math.pow(0.2, dt));
    const c = this.cam,
      C = sim.core,
      L = this.level,
      base = L.zoom || 1.035;
    const vh = H / base;
    let vw = vh * aspect,
      h = vh;
    if (aspect < 0.9) {
      h = L.noFol ? 760 : 880;
      vw = h * aspect;
    }
    const fol = vw < W * 0.97 ? 1 : 0.0;
    let tx = W / 2 + (C.x - W / 2) * (vw >= W ? 0.02 : 0.034),
      ty = H / 2 + (C.y - H / 2) * 0.05;
    if (fol) {
      tx = L.noFol ? W / 2 : C.x + this.face.lx * vw * 0.1 + this.look * vw * 0.26;
      const m = vw / 2 - 26;
      tx = Math.max(m, Math.min(W - m, tx));
    }
    ty = h > H + 16 ? H / 2 + 6 : Math.max(h / 2 - 8, Math.min(H - h / 2 + 8, ty));
    const k = dt === 0 ? 1 : 1 - Math.pow(0.05, dt);
    c.x += (tx - c.x) * k;
    c.y += (ty - c.y) * k;
    c.shake = (c.shake || 0) * Math.pow(0.002, dt);
    const sx = Math.sin(this.t * 61) * c.shake,
      sy = Math.cos(this.t * 53) * c.shake;
    this.view = [c.x - vw / 2 + sx, c.y - h / 2 + sy, vw, h];
  }

  /* 1 フレーム描く。alpha: サブステップの端数、ctl: ねらいの表示 */
  frame(sim, alpha, ctl) {
    const back = (1 - alpha) * SUB;
    this.gl.disable(this.gl.DEPTH_TEST);
    drawScene(this, sim);
    drawGadgets(this, sim);
    drawPlants(this, sim);
    drawField(this, sim, back);
    composeFluid(this, sim, back, ctl);
    drawParticles(this, sim);
    finish(this);
  }

  /* 画面の座標（クライアント px）→ 世界 */
  toWorld(x, y) {
    const r = this.cv.getBoundingClientRect();
    return [
      this.view[0] + ((x - r.left) / r.width) * this.view[2],
      this.view[1] + ((y - r.top) / r.height) * this.view[3],
    ];
  }

  /* 世界 → 画面の割合（0〜1） */
  toScreen(x, y) {
    return [(x - this.view[0]) / this.view[2], (y - this.view[1]) / this.view[3]];
  }
}
