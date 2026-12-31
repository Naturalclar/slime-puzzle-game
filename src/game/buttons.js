/* 画面のボタン。読み込むだけで効く */
import { AU } from '../audio/index.js';
import { $ } from './dom.js';
import { game } from './state.js';
import { save, store } from './save.js';
import { go, toTitle, restart, again, openMap, closeMap } from './screens.js';

$('shaft').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b && !b.disabled) {
    AU.play({ t: 'ui' });
    AU.start();
    go(+b.dataset.lv);
  }
});
$('start').onclick = () => {
  AU.start();
  AU.play({ t: 'ui' });
  go(0);
};
$('cont').onclick = () => {
  AU.start();
  AU.play({ t: 'ui' });
  go(save.open - 1);
};
$('tomap').onclick = () => {
  AU.start();
  openMap();
};
$('next').onclick = () => {
  AU.play({ t: 'ui' });
  go(game.lv + 1);
};
$('again').onclick = again;
$('mapback').onclick = closeMap;
$('maptitle').onclick = () => {
  AU.play({ t: 'ui' });
  toTitle();
};
$('endback').onclick = () => {
  AU.play({ t: 'ui' });
  toTitle();
};
$('bre').onclick = e => {
  e.currentTarget.blur();
  restart();
};
$('bmap').onclick = e => {
  e.currentTarget.blur();
  openMap();
};

/* 音の入り切り */
const mute = () => {
  const on = AU.on;
  for (const b of document.querySelectorAll('.snd')) {
    b.classList.toggle('off', !on);
    b.setAttribute('aria-label', on ? '音を消す' : '音を出す');
  }
};
for (const b of document.querySelectorAll('.snd'))
  b.onclick = e => {
    e.currentTarget.blur();
    AU.start();
    AU.toggle();
    mute();
    store();
  };
mute();
