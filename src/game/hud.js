/* 遊んでいる間の表示: 層の名前・からだの量・ヒント・器の残り */
import { LEVELS } from '../levels/levels.js';
import { game } from './state.js';
import { $, cv } from './dom.js';
import { LABEL } from './labels.js';

let hudY = 500;

/* ヒントに添える操作名。[キーボード・マウス, タッチ] */
const KEYS = {
  move: ['← →', '左右のボタン'],
  jump: ['Space', 'はねる'],
  melt: ['↓ 長押し', 'とける 長押し'],
  spit: ['押してねらう', '画面を押す'],
  none: ['', ''],
};

/* ステージに入ったときに一度 */
export function hudStatic() {
  const { sim, lv } = game;
  hudY = LEVELS[lv].drain.y;
  const L = LEVELS[lv];
  $('no').textContent = `第${LABEL[lv]}層`;
  $('name').textContent = L.name;
  $('depth').textContent = `地下 ${L.depth}m`;
  const m = Math.max(sim.total, L.leaf[2]);
  $('marks').innerHTML = L.leaf
    .map(
      (v, i) =>
        `<i style="left:${(v / m) * 100}%"><svg viewBox="0 0 40 48"><path d="M20 3C24 13 36 21 36 32a16 14 0 0 1-32 0C4 21 16 13 20 3z"/></svg></i>`,
    )
    .join('');
  game.hintKey = '~';
}

/* 毎フレーム */
export function hudFrame() {
  const { sim, gfx } = game;
  const L = LEVELS[game.lv],
    C = sim.core,
    m = Math.max(sim.total, L.leaf[2]);
  $('fill').style.transform = `scaleX(${Math.min(1, (C.n + sim.delivered) / m)})`;
  document.querySelectorAll('#marks i').forEach((e, i) => e.classList.toggle('ok', C.n + sim.delivered >= L.leaf[i]));
  $('give').style.transform = `scaleX(${Math.min(1, sim.delivered / m)})`;
  let h = null;
  for (const q of L.hints || [])
    if (
      C.x > q.x &&
      C.x < q.x + q.w &&
      (q.y === undefined || Math.abs(C.y - q.y + 40) < 110) &&
      (!q.after || sim.gates.some(g => g.id === q.after && g.open > 0.5))
    )
      h = q;
  let left = C.n;
  for (const c of sim.comps) if (!c.main) left += c.n;
  let k = h ? h.s : '';
  const short = !sim.done && sim.t > 2 && (left + sim.delivered < L.drain.need || (L.stuck && L.stuck(sim)));
  if (short) k = '#short';
  const D = sim.drain,
    near = !short && D.near > 0.4 && !D.ok && Math.abs(C.x - D.x) < 90 && Math.abs(C.y - D.y) < 120 && sim.melt < 0.4;
  if (near) k = '#need';
  if (k !== game.hintKey) {
    game.hintKey = k;
    const e = $('hint');
    if (!k) e.classList.remove('in');
    else {
      const lab = h && KEYS[h.k] ? KEYS[h.k][game.touch ? 1 : 0] : '';
      e.innerHTML = short
        ? `${left + sim.delivered < L.drain.need ? 'からだが足りない' : 'これ以上は進めない'}${game.touch ? '' : ' <kbd>R</kbd>'} やりなおそう`
        : near
          ? '器がひらくには、からだが足りない'
          : (lab ? `<kbd>${lab}</kbd> ` : '') + h.s;
      e.classList.add('in');
    }
  }
  let topY = D.y;
  if (D.near > 0.15 || sim.delivered)
    for (let i = 0; i < sim.n; i += 2)
      if (!sim.type[i] && Math.abs(sim.x[i] - D.x) < 70 && sim.y[i] < topY && sim.y[i] > D.y - 190) topY = sim.y[i];
  hudY += (topY - hudY) * 0.15;
  const s = gfx.toScreen(D.x, hudY - 46),
    nd = $('need'),
    v = C.n + sim.delivered;
  nd.style.left = s[0] * cv.clientWidth + 'px';
  nd.style.top = s[1] * cv.clientHeight + 'px';
  const show_ = Math.abs(C.x - D.x) < 260 && Math.abs(C.y - D.y) < 200;
  nd.classList.toggle('in', show_);
  if (show_) {
    nd.firstElementChild.textContent = sim.delivered || v;
    nd.lastElementChild.textContent = L.drain.need;
    nd.classList.toggle('ok', v >= L.drain.need);
  }
}
