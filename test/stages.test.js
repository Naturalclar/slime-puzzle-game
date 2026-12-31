// 全ステージの自動プレイ検証。描画なしで流体エンジンだけを動かす。
//   node --test
const test = require('node:test'),
  assert = require('node:assert');
const N = require('../sim.js'),
  L = require('../levels.js').LEVELS;

// 操作の部品と、各ステージの模範解答
const I = s => s.input;
function* wait(s, t) {
  for (let k = 0; k < t * 120; k++) yield;
}
function* go(s, x, o = {}) {
  let k = 0,
    last = s.core.x,
    st = 0;
  while (Math.abs(s.core.x - x) > (o.tol || 8) && k++ < 120 * (o.max || 12)) {
    I(s).mx = Math.sign(x - s.core.x) * Math.min(1, Math.abs(x - s.core.x) / 40 + 0.25);
    if (o.jump && k % 50 == 0 && Math.abs(s.core.vx) < 40) I(s).jump = true;
    yield;
  }
  I(s).mx = 0;
  yield* wait(s, 0.25);
}
function* jumpTo(s, x, o = {}) {
  I(s).mx = Math.sign(x - s.core.x);
  for (let k = 0; k < (o.run || 0) * 120; k++) yield;
  I(s).jump = true;
  yield* wait(s, 0.1);
  let k = 0;
  while (k++ < 200 && !(s.core.ground && k > 20)) {
    I(s).mx = Math.max(-1, Math.min(1, (x - s.core.x) / 30));
    yield;
  }
  I(s).mx = 0;
  yield* wait(s, 0.3);
}
function* melt(s, t, mx = 0) {
  I(s).melt = true;
  I(s).mx = mx;
  yield* wait(s, t);
  I(s).melt = false;
  I(s).mx = 0;
  yield;
}
function* spitAt(s, x, y) {
  const a = N.aimSpit(x - s.core.x, y - s.core.y, s.core.r);
  I(s).spit = { vx: a.vx, vy: a.vy };
  yield* wait(s, 1.2);
}
function* drain(s) {
  yield* go(s, s.drain.x, { tol: 6 });
  yield* wait(s, 0.5);
  I(s).melt = true;
  let k = 0;
  while (!s.done && k++ < 120 * 8) {
    I(s).mx = Math.abs(s.core.x - s.drain.x) > 16 ? Math.sign(s.drain.x - s.core.x) : 0;
    yield;
  }
  I(s).melt = false;
}
const B = [
  function* (s) {
    yield* go(s, 385);
    yield* jumpTo(s, 560);
    yield* go(s, 820);
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 430);
    yield* jumpTo(s, 680);
    yield* go(s, 900);
    yield* go(s, 1110, { jump: true });
    yield* go(s, 640);
    yield* go(s, 530);
    yield* melt(s, 1.6);
    yield* wait(s, 1);
    yield* melt(s, 3, -1);
    yield* wait(s, 1.2);
    yield* drain(s);
  },
  function* (s) {
    for (let k = 0; k < 4 && !s.plates[0].on; k++) {
      yield* go(s, 340);
      yield* wait(s, 0.6);
      yield* spitAt(s, 616, 325);
      yield* wait(s, 1);
    }
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 400, { max: 3 });
    yield* wait(s, 1);
    yield* go(s, 290);
    yield* wait(s, 9);
    yield* go(s, 440, { max: 3 });
    for (let k = 0; k < 4 && s.core.y > 372; k++) {
      yield* jumpTo(s, 600);
    }
    yield* drain(s);
  },
  function* (s) {
    for (let r = 0; r < 5 && s.gates[0].open < 0.95; r++) {
      yield* go(s, 476);
      yield* melt(s, 2.4);
      yield* wait(s, 1.4);
      if (s.gates[0].open > 0.95) break;
      for (let q = 0; q < 4 && s.core.y > 240; q++) {
        yield* go(s, 385);
        yield* jumpTo(s, 270);
        yield* jumpTo(s, 165);
        yield* jumpTo(s, 66);
        yield* jumpTo(s, 240);
      }
    }
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 480);
    for (let k = 0; k < 4; k++) yield* spitAt(s, 800, 380);
    yield* go(s, 520);
    yield* jumpTo(s, 720);
    yield* go(s, 860);
    yield* go(s, 760);
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 350);
    yield* wait(s, 0.8);
    yield* spitAt(s, 907, 400);
    yield* go(s, 270);
    yield* jumpTo(s, 120);
    yield* wait(s, 8);
    yield* go(s, 1000, { jump: true });
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 450, { max: 3 });
    yield* wait(s, 1);
    for (let k = 0; k < 4 && s.core.x < 655; k++) {
      yield* melt(s, 3.2, 1);
      yield* wait(s, 2);
    }
    yield* go(s, 860, { max: 3 });
    for (let k = 0; k < 8 && s.core.x < 930; k++) yield* jumpTo(s, 980);
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 640, { tol: 3 });
    yield* melt(s, 3.2);
    yield* wait(s, 4);
    const d = s.core.x < 640 ? 1 : -1;
    yield* go(s, 640 + d * 330, { jump: true });
    yield* wait(s, 0.5);
    yield* drain(s);
  },
  function* (s) {
    yield* go(s, 306, { tol: 4 });
    yield* wait(s, 0.3);
    yield* melt(s, 1.5);
    yield* wait(s, 1);
    yield* go(s, 180);
    yield* wait(s, 0.5);
    yield* go(s, 500, { max: 4 });
    yield* wait(s, 1);
    for (let k = 0; k < 4 && s.core.x > 235; k++) {
      yield* melt(s, 3, -1);
      yield* wait(s, 1.5);
    }
    yield* go(s, 170, { max: 3 });
    for (let k = 0; k < 4 && s.core.x < 285; k++) {
      yield* melt(s, 3, 1);
      yield* wait(s, 1.5);
    }
    yield* go(s, 500, { max: 4 });
    for (let k = 0; k < 8 && s.core.x < 590; k++) yield* jumpTo(s, 640);
    yield* go(s, 650);
    for (let k = 0; k < 4 && !s.plates[0].on; k++) {
      yield* wait(s, 0.5);
      yield* spitAt(s, 798, 270);
      yield* wait(s, 0.8);
    }
    yield* wait(s, 1);
    yield* go(s, 1110, { jump: true });
    yield* drain(s);
  },
];
// 解けてはいけない雑な遊び方
const NAIVE = {
  mash: function* (s) {
    for (let k = 0; k < 120 * 14; k++) {
      I(s).mx = 1;
      if (k % 60 == 0) I(s).jump = true;
      yield;
    }
    I(s).mx = 0;
    yield* wait(s, 0.5);
    yield* drain(s);
  },
  walk: function* (s) {
    for (let k = 0; k < 120 * 9; k++) {
      I(s).mx = 1;
      yield;
    }
    yield* drain(s);
  },
  spit1: function* (s) {
    yield* wait(s, 1);
    yield* spitAt(s, s.core.x + 200, s.core.y - 60);
    for (let k = 0; k < 120 * 14; k++) {
      I(s).mx = 1;
      if (k % 60 == 0) I(s).jump = true;
      yield;
    }
    yield* drain(s);
  },
};

function play(level, make, limit) {
  const s = new N.Sim(level),
    g = make(s);
  let idle = 0;
  for (let k = 0; k < 120 * limit && !s.done && !s.failed; k++) {
    if (g.next().done && ++idle > 120 * 8) break;
    s.step();
  }
  return s;
}

L.forEach((level, i) => {
  test(`${i + 1} ${level.name}: 模範解答で解ける`, () => {
    const s = play(level, B[i], 90);
    assert.ok(s.done, `解けなかった（届けた量 ${s.delivered}/${s.total}）`);
    assert.ok(s.delivered >= level.drain.need);
  });
  if (i === 0) return; // 最初の層は練習面なので、雑な操作で解けてよい
  for (const name in NAIVE)
    test(`${i + 1} ${level.name}: ${name} では解けない`, () => {
      assert.ok(!play(level, NAIVE[name], 40).done);
    });
});
