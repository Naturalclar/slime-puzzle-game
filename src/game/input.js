/* 入力: キーボード・ポインター・画面のボタン。読み込むと受け付けを始める */
import { aimSpit, SPITG } from '../sim/aim.js';
import { AU } from '../audio/index.js';
import { game, playing } from './state.js';
import { cv } from './dom.js';
import { layout } from './layout.js';
import { restart, again, openMap, closeMap } from './screens.js';

/* 押しているキー。l r u: 向き、j: はねる、m: とける、x: 飛ばす */
const key = {};
/* 題字をつつく指 */
let poke = null;

const KM = {
  ArrowLeft: 'l',
  KeyA: 'l',
  ArrowRight: 'r',
  KeyD: 'r',
  ArrowUp: 'u',
  KeyW: 'u',
  Space: 'j',
  ArrowDown: 'm',
  KeyS: 'm',
  ShiftLeft: 'm',
  ShiftRight: 'm',
  KeyX: 'x',
  KeyJ: 'x',
};

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onBtn = document.activeElement && document.activeElement.tagName === 'BUTTON';
  if (onBtn && (e.code === 'Space' || e.code === 'Enter')) return;
  const k = KM[e.code];
  if (!k) {
    if (game.screen === 'play' && !e.repeat) {
      if (e.code === 'KeyR') restart();
      if (e.code === 'Escape' || e.code === 'KeyM') openMap();
    } else if (game.screen === 'map' && (e.code === 'Escape' || e.code === 'KeyM')) closeMap();
    else if (game.screen === 'clear' && e.code === 'KeyR') {
      again();
    }
    return;
  }
  if (playing()) e.preventDefault();
  if (e.repeat) return;
  setTouch(false);
  AU.start();
  key[k] = 1;
  if ((k === 'u' || k === 'j') && playing() && !game.kAim && game.sim) game.sim.input.jump = true;
  if (k === 'x' && game.screen === 'play') game.kAim = { x: game.sim.core.face * 230, y: -70 };
});

addEventListener('keyup', e => {
  const k = KM[e.code];
  if (!k) return;
  key[k] = 0;
  if (k === 'x' && game.kAim) {
    shoot(game.sim.core.x + game.kAim.x, game.sim.core.y + game.kAim.y);
    game.kAim = null;
  }
});

addEventListener('blur', () => {
  for (const k in key) key[k] = 0;
  game.aimP = game.kAim = null;
});

function setTouch(v) {
  if (game.touch === v) return;
  game.touch = v;
  document.documentElement.classList.toggle('touch', v);
  game.hintKey = '';
  layout();
}

/* 世界の座標 (x, y) へ体の一部を飛ばす */
function shoot(x, y) {
  if (game.screen !== 'play' || game.sim.melt > 0.5) return;
  const C = game.sim.core;
  if (Math.hypot(x - C.x, y - C.y) < C.r * 0.9) return;
  const a = aimSpit(x - C.x, y - C.y, C.r);
  C.face = a.vx < 0 ? -1 : 1;
  game.sim.input.spit = { vx: a.vx, vy: a.vy };
}

cv.addEventListener('pointerdown', e => {
  AU.start();
  if (e.pointerType !== 'mouse') setTouch(true);
  if (e.button === 2) {
    game.aimP = null;
    return;
  }
  if (e.button) return;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (_) {}
  const w = game.gfx.toWorld(e.clientX, e.clientY);
  if (game.screen === 'title') {
    poke = { x: w[0], y: w[1], vx: 0, vy: 0, r: 64, t: 1, down: true };
    return;
  }
  if (game.screen === 'play') game.aimP = { id: e.pointerId, cx: e.clientX, cy: e.clientY };
});

cv.addEventListener('pointermove', e => {
  if (game.screen === 'title') {
    const w = game.gfx.toWorld(e.clientX, e.clientY);
    if (poke) {
      poke.vx = Math.max(-900, Math.min(900, (w[0] - poke.x) * 60));
      poke.vy = Math.max(-900, Math.min(900, (w[1] - poke.y) * 60));
      poke.x = w[0];
      poke.y = w[1];
      poke.t = 1;
    } else poke = { x: w[0], y: w[1], vx: 0, vy: 0, r: 40, t: 1 };
  } else if (game.aimP && e.pointerId === game.aimP.id) {
    game.aimP.cx = e.clientX;
    game.aimP.cy = e.clientY;
  }
});

cv.addEventListener('pointerup', e => {
  if (poke) {
    poke.down = false;
    poke.r = 40;
  }
  if (game.aimP && e.pointerId === game.aimP.id) {
    const w = game.gfx.toWorld(e.clientX, e.clientY);
    game.aimP = null;
    shoot(w[0], w[1]);
  }
});

cv.addEventListener('pointercancel', () => {
  game.aimP = null;
});

cv.addEventListener('pointerleave', () => {
  if (poke && !poke.down) poke = null;
});

cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  game.aimP = null;
});

for (const b of document.querySelectorAll('[data-k]')) {
  const k = b.dataset.k;
  const dn = e => {
      e.preventDefault();
      setTouch(true);
      AU.start();
      key[k] = 1;
      b.classList.add('dn');
      if (k === 'j' && game.sim) game.sim.input.jump = true;
      try {
        b.setPointerCapture(e.pointerId);
      } catch (_) {}
    },
    up = () => {
      key[k] = 0;
      b.classList.remove('dn');
    };
  b.addEventListener('pointerdown', dn);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', e => e.preventDefault());
}

/* 毎フレーム: 押している状態を sim.input へ、ねらいを ctl へ写す */
export function inputs(dt) {
  const { sim, gfx, ctl } = game;
  const I = sim.input,
    act = playing();
  I.mx = act && !game.kAim ? (key.r ? 1 : 0) - (key.l ? 1 : 0) : 0;
  I.melt = !!(act && key.m && !game.kAim);

  /* ねらっている点 (ax, ay) */
  let ax,
    ay,
    on = false;
  if (game.kAim) {
    game.kAim.x += ((key.r ? 1 : 0) - (key.l ? 1 : 0)) * 420 * dt;
    game.kAim.y += ((key.m ? 1 : 0) - (key.u ? 1 : 0)) * 420 * dt;
    ax = sim.core.x + game.kAim.x;
    ay = sim.core.y + game.kAim.y;
    on = true;
  } else if (game.aimP) {
    const w = gfx.toWorld(game.aimP.cx, game.aimP.cy);
    ax = w[0];
    ay = w[1];
    on = true;
  }
  const C = sim.core;
  if (on && game.screen === 'play' && sim.melt < 0.5 && Math.hypot(ax - C.x, ay - C.y) > C.r * 0.9) {
    const a = aimSpit(ax - C.x, ay - C.y, C.r),
      d = [];
    /* 点線: 飛ぶ道すじを、何かに当たるまでたどる */
    let x = C.x + a.ox,
      y = C.y + a.oy,
      vx = a.vx,
      vy = a.vy;
    for (let i = 0; i < 180 && d.length < 22; i++) {
      x += vx / 120;
      y += vy / 120;
      vy += SPITG / 120;
      if (sim.sdf(x, y) < 14 && i > 12) break;
      const hit = sim.plates.some(p => Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y + 8) < 14);
      if (hit) break;
      if (i > 7 && i % 9 === 0 && d.length < 21)
        d.push([
          x,
          y,
          (4.3 - d.length * 0.07) * Math.max(1, (gfx.view[2] / gfx.cv.clientWidth) * 0.9),
          C.n > 78 ? 0.95 : 0.3,
        ]);
    }
    d.push([x, y, 17, C.n > 78 ? -1 : -0.35]);
    ctl.dots = d;
    const l = Math.hypot(ax - C.x, ay - C.y);
    ctl.aim = [(ax - C.x) / l, (ay - C.y) / l];
  } else ctl.dots = ctl.aim = null;

  if (game.screen === 'title') {
    if (poke) {
      poke.t -= dt * 2;
      if (poke.t <= 0 && !poke.down) poke = null;
      else {
        poke.vx *= 0.9;
        poke.vy *= 0.9;
      }
    }
    sim.poke = poke;
  }
}
