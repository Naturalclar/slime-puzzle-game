import { SP } from '../sim/constants.js';
import { game } from './state.js';

/* 題字を流体で組む。文字を描いて、塗られた所に粒を置く */
export function logo(s) {
  const tall = game.gfx.w / game.gfx.h < 0.9,
    c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = '#000';
  g.lineWidth = tall ? 12 : 17;
  g.font = `900 ${tall ? 196 : 312}px "Nururi","Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif`;
  [...'ぬるり'].forEach((ch, i) => {
    const x = tall ? 640 : 640 + (i - 1) * 284,
      y = tall ? 130 + i * 178 : 258;
    g.fillText(ch, x, y);
    g.globalCompositeOperation = 'destination-out';
    g.strokeText(ch, x, y);
    g.globalCompositeOperation = 'source-over';
  });
  const d = g.getImageData(0, 0, 1280, 720).data,
    pts = [];
  let row = 0;
  for (let y = 20; y < 700; y += SP * 0.87, row++)
    for (let x = 40 + ((row & 1) * SP) / 2; x < 1240; x += SP)
      if (d[((y | 0) * 1280 + (x | 0)) * 4 + 3] > 120) pts.push([x, y, 0]);
  s.addAnchored(pts.slice(0, 2700));
  if (tall) for (let i = 0; i < s.n; i++) if (s.own[i]) s.x[i] = s.px[i] = s.x[i] + 642;
}
