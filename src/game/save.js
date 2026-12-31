/* 記録: 開いた層と、層ごとの最高の量。ブラウザに保存する */
import { LEVELS } from '../levels/levels.js';
import { AU } from '../audio/index.js';

export const TOTAL = LEVELS.length;
export const save = { open: 1, best: {} };

try {
  const s = JSON.parse(localStorage.getItem('nururi.save') || 'null');
  if (s && s.best) Object.assign(save, { open: Math.max(1, Math.min(TOTAL, s.open | 0)), best: s.best });
  if (localStorage.getItem('nururi.mute') === '1') AU.on = false;
} catch (e) {
  /* 保存が使えない環境では、記録なしで遊ぶ */
}

export const store = () => {
  try {
    localStorage.setItem('nururi.save', JSON.stringify(save));
    localStorage.setItem('nururi.mute', AU.on ? '0' : '1');
  } catch (e) {
    /* 同上 */
  }
};

/* i 番の層で量 v のときのしずくの数（0〜3） */
export const leaves = (i, v) => LEVELS[i].leaf.filter(x => v >= x).length;
