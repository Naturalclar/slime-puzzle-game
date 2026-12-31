/* 毎フレームの進行 */
import { SUB } from '../sim/constants.js';
import { AU } from '../audio/index.js';
import { game, playing } from './state.js';
import { layout } from './layout.js';
import { inputs } from './input.js';
import { hudFrame } from './hud.js';
import { go, onClear } from './screens.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
let acc = 0,
  lastT = 0,
  slow = 0;

/* 読み込みを 1 フレームあたり 9 ミリ秒ずつ進める */
function stepLoading() {
  const { it, then } = game.loading,
    t0 = performance.now();
  let r;
  do {
    r = it.next();
  } while (!r.done && performance.now() - t0 < 9);
  if (r.done) {
    game.loading = null;
    if (then) then();
  }
}

/* 絞りを動かし、端まで来たら次へ進める */
function stepIris(dt) {
  game.irisT = Math.max(0, Math.min(1, game.irisT + game.irisDir * dt * 1.7));
  if (game.irisT > 0 && game.irisT < 1) return;
  const cb = game.irisCb;
  game.irisDir = 0;
  game.irisCb = null;
  if (cb) cb();
}

/* エンジンの出来事を、描画・音・進行へ伝える */
function handleEvents() {
  const { sim, gfx } = game,
    inPlay = game.screen === 'play';
  for (const e of sim.events) {
    gfx.event(e, sim);
    if (inPlay || e.t === 'jump' || e.t === 'land') AU.play(e);
    if (e.t === 'clear' && inPlay) onClear();
    if (e.t === 'fail') {
      AU.play(e);
      setTimeout(() => game.screen === 'play' && game.sim && game.sim.failed && go(game.lv), 700);
    }
    if (e.t === 'land' && e.v > 420 && !still.matches) gfx.cam.shake = 1.6;
  }
  sim.events.length = 0;
}

export function step(dt) {
  if (game.loading) return stepLoading();
  if (game.irisDir) stepIris(dt);
  if (!game.sim) return;
  const { sim, gfx, ctl } = game;
  inputs(dt);
  if (playing()) {
    /* 物理は決まった刻みで進める。遅れが 5 回分を超えたら、追いつくのをあきらめる */
    acc += dt;
    let k = 0;
    while (acc >= SUB && k < 5) {
      sim.step();
      acc -= SUB;
      k++;
    }
    if (k === 5) acc = 0;
    handleEvents();
    gfx.tick(dt, sim, ctl);
    AU.frame(sim);
    if (game.screen === 'play') hudFrame();
  }
  gfx.camera(sim, dt, gfx.w / gfx.h, ctl.aim);
}

export function draw() {
  const { sim, gfx } = game;
  if (!sim || !gfx.fg) return;
  const D = sim.drain,
    a = gfx.w / gfx.h,
    C = sim.core;
  /* 絞りの中心: ふだんは体、クリアしたときは器 */
  let c = game.irisDir < 0 && sim.done && D ? gfx.toScreen(D.x, D.y) : gfx.toScreen(C.n ? C.x : 640, C.n ? C.y : 360);
  c = [Math.max(0.05, Math.min(0.95, c[0])), Math.max(0.05, Math.min(0.95, c[1]))];
  const e = game.irisT * game.irisT * (3 - 2 * game.irisT);
  gfx.iris = [c[0], c[1], e * (a + 0.6), game.irisT < 1 ? 1 : 0];
  gfx.frame(sim, Math.min(1, acc / SUB), game.ctl);
}

export function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  if (document.hidden) return;
  step(dt);
  draw();
  /* 重い状態が続いたら、解像度を下げる */
  if (!game.loading && game.sim && !game.irisDir) {
    slow += dt > 0.026 ? 1 : dt < 0.019 ? -1 : 0;
    slow = Math.max(0, slow);
    if (slow > 70 && game.gfx.quality > 0.5) {
      game.gfx.quality -= 0.17;
      slow = 0;
      layout();
    }
  }
}
