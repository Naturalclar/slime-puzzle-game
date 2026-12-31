/* ぬるり — 描画 */
(function (root) {
  'use strict';
  const N = root.NURURI,
    SH = N.SH,
    { W, H, PADX, PADY, GW, GH } = N;
  const MOODS = [
    {
      sun: [1.22, 1.0, 0.66],
      ambT: [0.21, 0.3, 0.29],
      ambB: [0.1, 0.17, 0.15],
      ra: [0.4, 0.28, 0.145],
      rb: [0.21, 0.19, 0.13],
      moss: [0.23, 0.37, 0.055],
      fog: [0.19, 0.25, 0.19],
      fogB: [0.03, 0.15, 0.155],
      goal: [1.0, 0.62, 0.16],
      exp: 1.02,
    },
    {
      sun: [0.88, 1.04, 0.84],
      ambT: [0.12, 0.27, 0.29],
      ambB: [0.05, 0.17, 0.19],
      ra: [0.27, 0.245, 0.165],
      rb: [0.115, 0.165, 0.155],
      moss: [0.12, 0.32, 0.1],
      fog: [0.075, 0.215, 0.215],
      fogB: [0.012, 0.115, 0.15],
      goal: [1.0, 0.66, 0.22],
      exp: 1.12,
    },
    {
      sun: [0.78, 0.92, 1.14],
      ambT: [0.17, 0.25, 0.36],
      ambB: [0.13, 0.12, 0.17],
      ra: [0.235, 0.19, 0.185],
      rb: [0.11, 0.12, 0.175],
      moss: [0.075, 0.22, 0.165],
      fog: [0.065, 0.125, 0.19],
      fogB: [0.022, 0.07, 0.125],
      goal: [1.0, 0.58, 0.2],
      exp: 1.2,
    },
    {
      sun: [1.12, 0.98, 0.66],
      ambT: [0.17, 0.29, 0.28],
      ambB: [0.14, 0.27, 0.22],
      ra: [0.36, 0.29, 0.18],
      rb: [0.17, 0.215, 0.18],
      moss: [0.21, 0.42, 0.1],
      fog: [0.15, 0.32, 0.28],
      fogB: [0.03, 0.24, 0.235],
      goal: [1.0, 0.78, 0.32],
      exp: 1.05,
    },
  ];

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      const gl = (this.gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: !!root.NURURI_KEEP,
      }));
      if (!gl) throw new Error('webgl2');
      this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
      gl.getExtension('EXT_float_blend');
      gl.getExtension('OES_texture_float_linear');
      const mk = (v, f, n) => {
        const c = (t, s) => {
          const o = gl.createShader(t);
          gl.shaderSource(o, s);
          gl.compileShader(o);
          return o;
        };
        const p = gl.createProgram(),
          a = c(gl.VERTEX_SHADER, v),
          b = c(gl.FRAGMENT_SHADER, f);
        gl.attachShader(p, a);
        gl.attachShader(p, b);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw new Error(
            n + ': ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p),
          );
        const u = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
          const q = gl.getActiveUniform(p, i);
          u[q.name.replace('[0]', '')] = gl.getUniformLocation(p, q.name);
        }
        return { p, u, n };
      };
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
      this.spA = new Float32Array(N.MAX * 5);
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
        dpr = Math.min(root.devicePixelRatio || 1, 2);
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
      gl2: {
        const g = this.gl;
        g.bindFramebuffer(g.FRAMEBUFFER, this.fld.fb);
        this.mrt = g.createFramebuffer();
        g.bindFramebuffer(g.FRAMEBUFFER, this.mrt);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.fld.t, 0);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, this.vel.t, 0);
        g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
      }
      const m = 720 / 300;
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

    /* ---- ステージの下ごしらえ（分割して焼く。ジェネレータ） ---- */
    *load(level, sim, index) {
      const gl = this.gl;
      this.level = level;
      this.seed = (index * 1.713 + 0.37) % 7;
      this.mood = MOODS[level.mood || 0];
      this.fx.length = 0;
      this.light = level.light || [level.start ? level.start.x : 640, -150];
      const ocx = level.ocu ? level.ocu[0] : 700 + 260 * Math.sin(index * 2.1 + 1),
        ocy = level.ocu ? level.ocu[1] : 150;
      this.ocu = [ocx, ocy];
      const bgp = level.bg || [1, 1, 0];
      if (!this.sdfT) this.sdfT = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.sdfT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GW, GH, 0, gl.RED, gl.FLOAT, sim.sd);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      const full = [-PADX, -PADY, W + PADX * 2, H + PADY * 2],
        sc = Math.min(2, Math.max(1, (this.h / 720) * 1.06)),
        bw = Math.round(full[2] * sc),
        bh = Math.round(full[3] * sc);
      if (!this.vis) {
        this.vis = this.tex(544, 352);
        this.visT = this.tex(544, 352);
      }
      if (!this.fg || this.fg.w !== bw) {
        this.free(this.fg);
        this.free(this.bg);
        this.free(this.mid);
        this.fg = this.tex(bw, bh);
        this.bg = this.tex(Math.round(bw * 0.75), Math.round(bh * 0.75), 'hdr');
        this.mid = this.tex(bw, bh, 'hdr');
      }
      gl.disable(gl.BLEND);
      const bands = function* (self, dst, n) {
        gl.enable(gl.SCISSOR_TEST);
        for (let i = 0; i < n; i++) {
          const y0 = Math.floor((dst.h * i) / n),
            y1 = Math.floor((dst.h * (i + 1)) / n);
          gl.scissor(0, y0, dst.w, y1 - y0);
          self.tri();
          if (i < n - 1) {
            yield;
            gl.enable(gl.SCISSOR_TEST);
            self.re();
          }
        }
        gl.disable(gl.SCISSOR_TEST);
      };
      let setup;
      this.re = () => {
        gl.disable(gl.BLEND);
        setup();
      };
      (setup = () => {
        this.use(this.P.vis, this.vis, full);
        this.f('uOs', bgp[0]);
      })();
      yield* bands(this, this.vis, 4);
      gl.disable(gl.SCISSOR_TEST);
      for (const [s, d, x, y] of [
        [this.vis, this.visT, 1.3, 0],
        [this.visT, this.vis, 0, 1.3],
      ]) {
        this.use(this.P.blur, d, full);
        this.bind('uTex', s);
        this.f('uDir', x / 544, y / 352);
        this.tri();
      }
      yield;
      (setup = () => {
        this.use(this.P.bg, this.bg, full);
        this.f('uOcu', ocx, ocy);
        this.f('uHorizon', level.hz || 505);
        this.f('uMood', level.mood || 0);
        this.f('uBgP', bgp[0], bgp[1], bgp[2], 0);
      })();
      yield* bands(this, this.bg, 9);
      yield;
      (setup = () => {
        this.use(this.P.mid, this.mid, full);
        this.f('uOcu', ocx, ocy);
      })();
      yield* bands(this, this.mid, 6);
      yield;
      const st = this.decor(level, sim, index);
      (setup = () => {
        this.use(this.P.fg, this.fg, full);
        this.bind('uVis', this.vis);
        if (st.length) gl.uniform4fv(this.cur.u.uStal, new Float32Array(st.flat()));
        gl.uniform1i(this.cur.u.uNStal, st.length);
      })();
      yield* bands(this, this.fg, 10);
      gl.disable(gl.SCISSOR_TEST);
    }
    /* 鍾乳石・草・根・しだの配置 */
    decor(level, sim, index) {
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
      this.tips = [];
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
              if (l > 26) this.tips.push([x, y0 + l]);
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
      const gl = this.gl;
      this.nPlant = Math.min(A.length, 2600);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.plBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A.slice(0, 2600).flat()), gl.STATIC_DRAW);
      return stal;
    }

    /* ---- 粒 ---- */
    puff(o) {
      if (this.fx.length < 700)
        this.fx.push(
          Object.assign(
            { x: 0, y: 0, vx: 0, vy: 0, s: 3, k: 0, c: [1, 1, 1], a: 1, life: 1, t: 0, g: 0, grow: 0, dr: 0.98 },
            o,
          ),
        );
    }
    event(e, sim) {
      const m = this.mood,
        rnd = (a, b) => a + Math.random() * (b - a),
        green = [0.42, 0.95, 0.1],
        wat = [m.fogB[0] * 3 + 0.25, m.fogB[1] * 3 + 0.35, m.fogB[2] * 3 + 0.35];
      if (e.t === 'steam')
        this.puff({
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
          this.puff({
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
          this.puff({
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
          this.puff({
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
          this.puff({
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
          this.puff({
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
          this.puff({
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
        this.puff({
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
        this.puff({ x: e.x, y: e.y, s: 2, grow: 26, k: 3, c: wat, a: 0.35, life: 0.55 });
        for (let i = 0; i < 4; i++)
          this.puff({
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
    tick(dt, sim, ctl) {
      this.t += dt;
      const F = this.fx;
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
          this.event({ t: 'drip', x: p.x, y: p.y + 1 }, sim);
          if (this.onDrip) this.onDrip(p.x);
        }
      }
      if (this.tips && this.tips.length && Math.random() < dt * 0.7) {
        const t = this.tips[(Math.random() * this.tips.length) | 0];
        this.puff({
          x: t[0],
          y: t[1],
          vy: 10,
          s: 1.7,
          k: 4,
          c: [this.mood.ambT[0] * 2, this.mood.ambT[1] * 2.4, this.mood.ambT[2] * 2.4],
          a: 0.8,
          life: 3,
          g: 900,
          dr: 1,
          fall: 1,
        });
      }
      /* 表情 */
      const f = this.face,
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
      if (Math.abs(lx) < 0.12) lx = C.face * 0.22 + Math.sin(this.t * 0.55) * 0.22;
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

    frame(sim, alpha, ctl) {
      const gl = this.gl,
        v = this.view,
        C = sim.core,
        pxs = this.h / v[3];
      gl.disable(gl.DEPTH_TEST);
      /* 1. 背景・岩 */
      gl.disable(gl.BLEND);
      this.use(this.P.scene, this.sc, v);
      this.bind('uBg', this.bg);
      this.bind('uMid', this.mid);
      this.bind('uFg', this.fg);
      this.bind('uVis', this.vis);
      this.f('uCam', this.cam.x, this.cam.y);
      const D = sim.drain;
      this.f(
        'uDrain',
        D ? D.x : 0,
        D ? D.y + 16 : 0,
        D ? Math.max(D.open, D.near * 0.35 * (D.ok ? 1 : 0.4)) : 0,
        D ? D.w : 0,
      );
      this.f('uCoreP', C.x, C.y);
      this.f('uCoreG', C.n > 8 ? Math.min(1.2, C.n / 240) : 0);
      this.tri();
      /* 2. ギミック */
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.use(this.P.gad, this.sc, v);
      this.bind('uVis', this.vis);
      gl.bindVertexArray(this.vao0);
      const G = (k, x, y, w, h, rot, a, b, c) => {
        gl.uniform1i(this.cur.u.uKind, k);
        this.f('uRect', x, y, w, h);
        this.f('uRot', rot || 0);
        this.f('uA', a || 0, b || 0, c || 0, 0);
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
          p.on ? 1.05 : Math.max(0.16 + 0.06 * Math.sin(this.t * 2.2), Math.min(1, p.load / p.need)),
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
      /* 岩の裏へ隠れた扉を隠すため岩を重ね直す必要はない: 扉は岩の前をすべる意匠 */
      /* 3. 植物 */
      if (this.nPlant) {
        this.use(this.P.plant, this.sc, v);
        this.bind('uVis', this.vis);
        const pu = new Float32Array(12);
        pu.set([C.n > 8 ? C.x : -9999, C.y, C.r, C.vx]);
        let j = 1;
        for (const c of sim.comps) if (!c.main && c.n > 24 && j < 3) pu.set([c.x, c.y, c.r, c.vx], 4 * j++);
        for (; j < 3; j++) pu.set([-9999, 0, 1, 0], 4 * j);
        gl.uniform4fv(this.cur.u.uPush, pu);
        gl.bindVertexArray(this.plVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 20, this.nPlant);
      }
      /* 4. 流体の場 */
      const A = this.spA,
        n = sim.n,
        back = (1 - alpha) * N.SUB;
      for (let i = 0; i < n; i++) {
        const k = i * 5;
        A[k] = sim.x[i] - sim.vx[i] * back;
        A[k + 1] = sim.y[i] - sim.vy[i] * back;
        A[k + 2] = sim.vx[i];
        A[k + 3] = sim.vy[i];
        A[k + 4] = sim.type[i] ? 1 : sim.own[i] || sim.fresh[i] || sim.home[i] ? 0 : 2;
      }
      this.use(this.P.splat, { fb: this.mrt, w: this.fld.w, h: this.fld.h }, v);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.f('uPx', this.fld.h / v[3]);
      this.f('uR', 13.2);
      gl.bindVertexArray(this.spVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spBuf);
      gl.bufferData(gl.ARRAY_BUFFER, A.subarray(0, n * 5), gl.DYNAMIC_DRAW);
      if (n) gl.drawArrays(gl.POINTS, 0, n);
      gl.disable(gl.BLEND);
      const blur = (s, d, x, y) => {
        this.use(this.P.blur, d, v);
        this.bind('uTex', s);
        this.f('uDir', x / s.w, y / s.h);
        this.tri();
      };
      const fs = (this.fld.h / 450) * 0.62;
      blur(this.fld, this.fl2, fs, 0);
      blur(this.fl2, this.fld, 0, fs);
      this.use(this.P.mask, this.msk, v);
      this.bind('uTex', this.fld);
      this.tri();
      blur(this.msk, this.b1t, 1.5, 0);
      blur(this.b1t, this.b1, 0, 1.5);
      blur(this.b1, this.b2t, 3.6, 0);
      blur(this.b2t, this.b2, 0, 1.8);
      blur(this.b2, this.b2t, 1.7, 0);
      blur(this.b2t, this.b2, 0, 1.7);
      /* 5. 流体の合成 */
      this.use(this.P.fluid, this.out, v);
      this.bind('uScene', this.sc);
      this.bind('uField', this.fld);
      this.bind('uVel', this.vel);
      this.bind('uB1', this.b1);
      this.bind('uB2', this.b2);
      this.bind('uVis', this.vis);
      this.f('uMelt', sim.melt);
      this.f('uCore', C.n > 8 ? C.x : -9999, C.y, Math.max(20, C.r));
      this.f('uPxl', 1.25 / v[2], 1.25 / v[3]);
      const fa = new Float32Array(32),
        fb = new Float32Array(32);
      let nf = 0;
      const f = this.face;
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
      gl.uniform4fv(this.cur.u.uFace, fa);
      gl.uniform4fv(this.cur.u.uFace2, fb);
      gl.uniform1i(this.cur.u.uNF, nf);
      const am = (ctl && ctl.dots) || [];
      if (am.length) gl.uniform4fv(this.cur.u.uAim, new Float32Array(am.slice(0, 24).flat()));
      gl.uniform1i(this.cur.u.uNAim, Math.min(24, am.length));
      this.tri();
      /* 6. 粒 */
      let m = 0;
      const Q = this.fxA,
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
      const S = this.mood.sun;
      for (const p of this.motes) {
        const T = this.t,
          yy = ((p.y + T * 0.006 * (0.4 + p.s)) % 1) * 640 - 20,
          sp = 60 + yy * 0.42,
          x = this.light[0] + (p.x - 0.5) * 2 * sp + Math.sin(T * 0.3 + p.p) * 14 + yy * 0.06;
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
            sim.rho && this.inside(sim, i) ? 0.62 : 0,
          );
        }
      for (const p of this.fx) {
        const q = p.t / p.life,
          a = p.a * (p.k === 1 ? Math.sin(Math.min(1, q * 1.3 + 0.15) * Math.PI) : 1 - q * q);
        put(p.x, p.y, p.s, p.k, p.c[0], p.c[1], p.c[2], Math.max(0, a));
      }
      if (m) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        this.use(this.P.fx, this.out, v);
        this.f('uPx', pxs);
        gl.bindVertexArray(this.fxVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
        gl.bufferData(gl.ARRAY_BUFFER, Q.subarray(0, m * 8), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.POINTS, 0, m);
        gl.disable(gl.BLEND);
      }
      /* 7. ブルームと仕上げ */
      this.use(this.P.bright, this.br, v);
      this.bind('uTex', this.out);
      this.f('uPxl', 1 / this.w, 1 / this.h);
      this.tri();
      blur(this.br, this.brt, 1.5, 0);
      blur(this.brt, this.br, 0, 1.5);
      this.use(this.P.copy, this.bs, v);
      this.bind('uTex', this.br);
      this.tri();
      blur(this.bs, this.bst, 1.5, 0);
      blur(this.bst, this.bs, 0, 1.5);
      blur(this.bs, this.bst, 1.6, 0);
      blur(this.bst, this.bs, 0, 1.6);
      this.use(this.P.final, null, v);
      this.bind('uTex', this.out);
      this.bind('uBloom', this.br);
      this.bind('uBloom2', this.bs);
      this.f('uFade', this.fade);
      this.f('uExp', this.mood.exp);
      this.f('uIris', ...this.iris);
      this.f('uRes', this.w, this.h);
      this.tri();
    }
    inside(sim, i) {
      return sim.cnt[i] > 13;
    }
    toWorld(x, y) {
      const r = this.cv.getBoundingClientRect();
      return [
        this.view[0] + ((x - r.left) / r.width) * this.view[2],
        this.view[1] + ((y - r.top) / r.height) * this.view[3],
      ];
    }
    toScreen(x, y) {
      return [(x - this.view[0]) / this.view[2], (y - this.view[1]) / this.view[3]];
    }
  }
  root.NURURI.Renderer = Renderer;
  root.NURURI.MOODS = MOODS;
})(self);
