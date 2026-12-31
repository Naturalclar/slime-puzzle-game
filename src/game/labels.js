/* 層の番号 */
export const LABEL = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/* しずくの絵。on: 取れているか */
export const LEAF = on =>
  `<svg viewBox="0 0 40 48" class="${on ? 'on' : ''}" aria-hidden="true"><path class="f" d="M20 3C24 13 36 21 36 32a16 14 0 0 1-32 0C4 21 16 13 20 3z"/><path class="g" d="M10.500 32.500c.5 4 3 6.500 6.500 7.200"/></svg>`;
