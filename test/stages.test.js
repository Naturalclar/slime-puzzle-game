// 全ステージの自動プレイ検証。描画なしで流体エンジンだけを動かす。
//   npm test
import test from 'node:test';
import assert from 'node:assert';
import { LEVELS } from '../src/levels/levels.js';
import { play } from './moves.js';
import { SOLUTIONS, NAIVE } from './solutions.js';

LEVELS.forEach((level, i) => {
  test(`${i + 1} ${level.name}: 模範解答で解ける`, () => {
    const s = play(level, SOLUTIONS[i], 90);
    assert.ok(s.done, `解けなかった（届けた量 ${s.delivered}/${s.total}）`);
    assert.ok(s.delivered >= level.drain.need);
  });
  if (i === 0) return; // 最初の層は練習面なので、雑な操作で解けてよい
  for (const name in NAIVE)
    test(`${i + 1} ${level.name}: ${name} では解けない`, () => {
      assert.ok(!play(level, NAIVE[name], 40).done);
    });
});
