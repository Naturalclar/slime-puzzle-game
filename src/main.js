/* ぬるり — 起動 */
import { Renderer } from './render/renderer.js';
import { AU } from './audio/index.js';
import { game } from './game/state.js';
import { $, cv } from './game/dom.js';
import { save } from './game/save.js';
import { layout } from './game/layout.js';
import { hudStatic } from './game/hud.js';
import { iris, show, enter, go } from './game/screens.js';
import { step, draw, frame } from './game/loop.js';
import './game/buttons.js';

/* 題字を流体で組むのに書体が要るので、読み込みを待つ（最長 2.5 秒） */
async function loadFonts() {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('900 200px "Nururi"', 'ぬるり'),
        document.fonts.load('500 20px "Nururi"', 'あ'),
      ]),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch (e) {
    /* 書体がなくても始める */
  }
}

/* d: 前回の状態（Claude のアーティファクトとして開き直したときだけ渡される） */
function begin(d) {
  if (d && d.save) Object.assign(save, d.save);
  $('boot').hidden = true;
  if (d && d.screen === 'play' && d.lv >= 0) {
    show('play');
    enter(d.lv, () => {
      hudStatic();
      iris(1);
    });
  } else {
    show('title');
    $('cont').hidden = save.open < 2;
    enter(-1, () => iris(1));
  }
  requestAnimationFrame(frame);
}

async function boot() {
  document.documentElement.classList.toggle('touch', game.touch);
  await loadFonts();
  try {
    game.gfx = new Renderer(cv);
  } catch (e) {
    $('nogl').hidden = false;
    $('boot').hidden = true;
    console.error(e);
    return;
  }
  game.gfx.onDrip = x => AU.play({ t: 'drip', x });
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    location.reload();
  });

  /* 開発用: コンソールから状態を見たり、go(3) で層へ飛んだりできる */
  window.__game = { state: game, save, step, draw, go, show };

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ lv: game.lv, screen: game.screen, save }));
  if (hot && hot.ready) hot.ready(begin);
  else begin(hot && hot.data);
}

addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => {
  if (AU.ctx) document.hidden ? AU.ctx.suspend() : AU.ctx.resume();
});
boot();
