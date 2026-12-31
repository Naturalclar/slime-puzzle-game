/* 画面の切り替えと、ステージの読み込み */
import { LEVELS } from '../levels/levels.js';
import { TITLE, ENDING } from '../levels/scenes.js';
import { Sim } from '../sim/sim.js';
import { AU } from '../audio/index.js';
import { game } from './state.js';
import { $ } from './dom.js';
import { TOTAL, save, store, leaves } from './save.js';
import { LABEL, LEAF } from './labels.js';
import { layout } from './layout.js';
import { logo } from './logo.js';
import { hudStatic } from './hud.js';

/* 絞りを動かす。dir: -1 で閉じ、1 で開く。動き終わったら cb */
export function iris(dir, cb) {
  game.irisDir = dir;
  game.irisCb = cb || null;
}

/* 重ねる画面を切り替える */
export function show(s) {
  game.screen = s;
  for (const k of ['title', 'clear', 'map', 'end']) $(k).hidden = k !== s;
  $('hud').hidden = s !== 'play';
  document.documentElement.dataset.screen = s;
  game.hintKey = '~';
  layout();
}

/* i 番のステージを読み込む（-1: 題字、-2: 結び）。絞りが閉じた状態で呼ぶ */
export function enter(i, then) {
  const L = i === -2 ? ENDING : i < 0 ? TITLE : LEVELS[i];
  if (i !== -2) game.lv = i;
  game.sim = null;
  const load = function* () {
    const { gfx } = game,
      s = new Sim(L);
    if (i === -1) logo(s);
    yield;
    yield* gfx.load(L, s, i < 0 ? 12 + i : i);
    game.sim = s;
    gfx.camera(s, 0, gfx.w / gfx.h);
    gfx.face.op = 1;
  };
  game.loading = { it: load(), then };
  game.aimP = game.kAim = null;
  AU.mood(L.mood || 0);
}

/* i 番のステージへ */
export function go(i) {
  iris(-1, () => {
    show('play');
    enter(i, () => {
      hudStatic();
      iris(1);
    });
  });
}

export function toTitle() {
  iris(-1, () =>
    enter(-1, () => {
      show('title');
      $('cont').hidden = save.open < 2;
      iris(1);
    }),
  );
}

export function restart() {
  if (game.screen !== 'play' || game.irisDir) return;
  AU.play({ t: 'ui' });
  go(game.lv);
}

export function again() {
  AU.play({ t: 'ui' });
  go(game.lv);
}

/* 一覧を閉じたときに戻る画面 */
let mapFrom = 'play';

export function openMap() {
  if (game.irisDir) return;
  AU.play({ t: 'ui' });
  mapFrom = game.screen;
  drawMap();
  show('map');
  $('mapback').focus({ preventScroll: true });
}

export function closeMap() {
  AU.play({ t: 'ui' });
  show(mapFrom === 'map' ? 'play' : mapFrom);
}

/* クリア: 記録して、結果（最後の層なら結び）へ */
export function onClear() {
  const { lv, sim } = game,
    v = sim.delivered;
  save.best[lv] = Math.max(save.best[lv] || 0, v);
  save.open = Math.max(save.open, Math.min(TOTAL, lv + 2));
  store();
  setTimeout(() => iris(-1, () => (LEVELS[lv].final ? showEnd() : showResult(lv, v, sim.total))), 500);
}

/* 結果: lv 番の層で、total のうち v を届けた */
function showResult(lv, v, total) {
  const L = LEVELS[lv],
    n = leaves(lv, v),
    nx = L.leaf[n];
  $('cname').textContent = L.name;
  $('cvol').textContent = v;
  $('ctot').textContent = total;
  $('cleaf').innerHTML = [0, 1, 2]
    .map(i => `<span style="animation-delay:${0.25 + i * 0.28}s" class="${i < n ? 'got' : ''}">${LEAF(i < n)}</span>`)
    .join('');
  $('cnote').textContent = nx ? `あと ${nx - v} で、しずくがもう一つ` : 'これ以上ない、みごとな流れ';
  show('clear');
  for (let i = 0; i < n; i++) setTimeout(() => AU.play({ t: 'leaf', i }), 330 + i * 280);
  $('next').focus({ preventScroll: true });
}

/* 結び: 全部の層の合計を出し、歩ける泉へ */
function showEnd() {
  let t = 0,
    a = 0;
  LEVELS.forEach((_, i) => {
    t += leaves(i, save.best[i] || 0);
    a += save.best[i] || 0;
  });
  $('endleaf').textContent = `${t} / ${TOTAL * 3}`;
  $('endvol').textContent = a;
  enter(-2, () => {
    show('end');
    iris(1);
  });
}

/* ステージ一覧 */
function drawMap() {
  $('shaft').innerHTML = LEVELS.map((L, i) => {
    const lock = i >= save.open,
      b = save.best[i] || 0,
      n = leaves(i, b);
    return `<li style="--i:${i}"><button data-lv="${i}" ${lock ? 'disabled' : ''} class="${i === game.lv ? 'here' : ''}"><b>${LABEL[i]}</b><span>${lock ? '……' : L.name}<small>地下 ${L.depth}m${b ? `・${b}` : ''}</small></span><em aria-label="しずく ${n} つ">${[0, 1, 2].map(k => LEAF(k < n)).join('')}</em></button></li>`;
  }).join('');
}
