import { game } from './state.js';
import { $ } from './dom.js';

/* 画面の大きさと向きに合わせる */
export function layout() {
  if (game.gfx) {
    const st = $('stage');
    const portrait = innerWidth / innerHeight < 0.9;
    st.classList.toggle('pad', portrait && game.touch && game.screen === 'play');
    if (game.gfx.size() && game.sim) game.gfx.camera(game.sim, 0, game.gfx.w / game.gfx.h);
  }
}
