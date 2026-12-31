import { W, H, PADX, PADY, GW, GH } from '../sim/constants.js';
import { MOODS } from './moods.js';
import { placeDecor } from './decor.js';

/* ---- ステージの下ごしらえ（分割して焼く。ジェネレータ） ---- */
export function* bake(gfx, level, sim, index) {
  const gl = gfx.gl;
  gfx.level = level;
  gfx.seed = (index * 1.713 + 0.37) % 7;
  gfx.mood = MOODS[level.mood || 0];
  gfx.fx.length = 0;
  gfx.light = level.light || [level.start ? level.start.x : 640, -150];
  const ocx = level.ocu ? level.ocu[0] : 700 + 260 * Math.sin(index * 2.1 + 1),
    ocy = level.ocu ? level.ocu[1] : 150;
  gfx.ocu = [ocx, ocy];
  const bgp = level.bg || [1, 1, 0];
  if (!gfx.sdfT) gfx.sdfT = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, gfx.sdfT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GW, GH, 0, gl.RED, gl.FLOAT, sim.sd);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const full = [-PADX, -PADY, W + PADX * 2, H + PADY * 2],
    sc = Math.min(2, Math.max(1, (gfx.h / 720) * 1.06)),
    bw = Math.round(full[2] * sc),
    bh = Math.round(full[3] * sc);
  if (!gfx.vis) {
    gfx.vis = gfx.tex(544, 352);
    gfx.visT = gfx.tex(544, 352);
  }
  if (!gfx.fg || gfx.fg.w !== bw) {
    gfx.free(gfx.fg);
    gfx.free(gfx.bg);
    gfx.free(gfx.mid);
    gfx.fg = gfx.tex(bw, bh);
    gfx.bg = gfx.tex(Math.round(bw * 0.75), Math.round(bh * 0.75), 'hdr');
    gfx.mid = gfx.tex(bw, bh, 'hdr');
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
  gfx.re = () => {
    gl.disable(gl.BLEND);
    setup();
  };
  (setup = () => {
    gfx.use(gfx.P.vis, gfx.vis, full);
    gfx.f('uOs', bgp[0]);
  })();
  yield* bands(gfx, gfx.vis, 4);
  gl.disable(gl.SCISSOR_TEST);
  for (const [s, d, x, y] of [
    [gfx.vis, gfx.visT, 1.3, 0],
    [gfx.visT, gfx.vis, 0, 1.3],
  ]) {
    gfx.use(gfx.P.blur, d, full);
    gfx.bind('uTex', s);
    gfx.f('uDir', x / 544, y / 352);
    gfx.tri();
  }
  yield;
  (setup = () => {
    gfx.use(gfx.P.bg, gfx.bg, full);
    gfx.f('uOcu', ocx, ocy);
    gfx.f('uHorizon', level.hz || 505);
    gfx.f('uMood', level.mood || 0);
    gfx.f('uBgP', bgp[0], bgp[1], bgp[2], 0);
  })();
  yield* bands(gfx, gfx.bg, 9);
  yield;
  (setup = () => {
    gfx.use(gfx.P.mid, gfx.mid, full);
    gfx.f('uOcu', ocx, ocy);
  })();
  yield* bands(gfx, gfx.mid, 6);
  yield;
  const st = placeDecor(gfx, level, sim, index);
  (setup = () => {
    gfx.use(gfx.P.fg, gfx.fg, full);
    gfx.bind('uVis', gfx.vis);
    if (st.length) gl.uniform4fv(gfx.cur.u.uStal, new Float32Array(st.flat()));
    gl.uniform1i(gfx.cur.u.uNStal, st.length);
  })();
  yield* bands(gfx, gfx.fg, 10);
  gl.disable(gl.SCISSOR_TEST);
}
