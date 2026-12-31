/* ぬるり — 進行・入力・画面 */
(function () {
  'use strict';
  const N = window.NURURI,
    $ = id => document.getElementById(id),
    LV = N.LEVELS,
    AU = N.Audio;
  const cv = $('view'),
    hud = $('hud');
  let R,
    sim,
    lv = -1,
    screen = 'boot',
    loading = null,
    acc = 0,
    lastT = 0,
    irisT = 0,
    irisDir = 0,
    irisCb = null,
    slow = 0,
    touch = matchMedia('(pointer: coarse)').matches,
    hintKey = '',
    deadT = 0,
    clearInfo = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const TOTAL = LV.length;
  const LABEL = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  /* ---- 記録 ---- */
  let save = { open: 1, best: {} };
  try {
    const s = JSON.parse(localStorage.getItem('nururi.save') || 'null');
    if (s && s.best) save = { open: Math.max(1, Math.min(TOTAL, s.open | 0)), best: s.best };
    if (localStorage.getItem('nururi.mute') === '1') AU.on = false;
  } catch (e) {}
  const store = () => {
    try {
      localStorage.setItem('nururi.save', JSON.stringify(save));
      localStorage.setItem('nururi.mute', AU.on ? '0' : '1');
    } catch (e) {}
  };
  const leaves = (i, v) => LV[i].leaf.filter(x => v >= x).length;
  const LEAF = on =>
    `<svg viewBox="0 0 40 48" class="${on ? 'on' : ''}" aria-hidden="true"><path class="f" d="M20 3C24 13 36 21 36 32a16 14 0 0 1-32 0C4 21 16 13 20 3z"/><path class="g" d="M10.500 32.500c.5 4 3 6.500 6.500 7.200"/></svg>`;

  /* ---- 入力 ---- */
  const key = {},
    ctl = { aim: null, dots: null };
  let aimP = null,
    kAim = null;
  const KM = {
    ArrowLeft: 'l',
    KeyA: 'l',
    ArrowRight: 'r',
    KeyD: 'r',
    ArrowUp: 'u',
    KeyW: 'u',
    Space: 'j',
    ArrowDown: 'm',
    KeyS: 'm',
    ShiftLeft: 'm',
    ShiftRight: 'm',
    KeyX: 'x',
    KeyJ: 'x',
  };
  const playing = () => screen === 'play' || screen === 'title' || screen === 'end';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onBtn = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (onBtn && (e.code === 'Space' || e.code === 'Enter')) return;
    const k = KM[e.code];
    if (!k) {
      if (screen === 'play' && !e.repeat) {
        if (e.code === 'KeyR') restart();
        if (e.code === 'Escape' || e.code === 'KeyM') openMap();
      } else if (screen === 'map' && (e.code === 'Escape' || e.code === 'KeyM')) closeMap();
      else if (screen === 'clear' && e.code === 'KeyR') {
        again();
      }
      return;
    }
    if (playing()) e.preventDefault();
    if (e.repeat) return;
    setTouch(false);
    AU.start();
    key[k] = 1;
    if ((k === 'u' || k === 'j') && playing() && !kAim && sim) sim.input.jump = true;
    if (k === 'x' && screen === 'play') kAim = { x: sim.core.face * 230, y: -70 };
  });
  addEventListener('keyup', e => {
    const k = KM[e.code];
    if (!k) return;
    key[k] = 0;
    if (k === 'x' && kAim) {
      shoot(sim.core.x + kAim.x, sim.core.y + kAim.y);
      kAim = null;
    }
  });
  addEventListener('blur', () => {
    for (const k in key) key[k] = 0;
    aimP = kAim = null;
  });
  function setTouch(v) {
    if (touch === v) return;
    touch = v;
    document.documentElement.classList.toggle('touch', v);
    hintKey = '';
    layout();
  }
  function shoot(x, y) {
    if (screen !== 'play' || sim.melt > 0.5) return;
    const C = sim.core;
    if (Math.hypot(x - C.x, y - C.y) < C.r * 0.9) return;
    const a = N.aimSpit(x - C.x, y - C.y, C.r);
    C.face = a.vx < 0 ? -1 : 1;
    sim.input.spit = { vx: a.vx, vy: a.vy };
  }
  cv.addEventListener('pointerdown', e => {
    AU.start();
    if (e.pointerType !== 'mouse') setTouch(true);
    if (e.button === 2) {
      aimP = null;
      return;
    }
    if (e.button) return;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch (_) {}
    const w = R.toWorld(e.clientX, e.clientY);
    if (screen === 'title') {
      poke = { x: w[0], y: w[1], vx: 0, vy: 0, r: 64, t: 1, down: true };
      return;
    }
    if (screen === 'play') aimP = { id: e.pointerId, cx: e.clientX, cy: e.clientY };
  });
  let poke = null;
  cv.addEventListener('pointermove', e => {
    if (screen === 'title') {
      const w = R.toWorld(e.clientX, e.clientY);
      if (poke) {
        poke.vx = Math.max(-900, Math.min(900, (w[0] - poke.x) * 60));
        poke.vy = Math.max(-900, Math.min(900, (w[1] - poke.y) * 60));
        poke.x = w[0];
        poke.y = w[1];
        poke.t = 1;
      } else poke = { x: w[0], y: w[1], vx: 0, vy: 0, r: 40, t: 1 };
    } else if (aimP && e.pointerId === aimP.id) {
      aimP.cx = e.clientX;
      aimP.cy = e.clientY;
    }
  });
  cv.addEventListener('pointerup', e => {
    if (poke) {
      poke.down = false;
      poke.r = 40;
    }
    if (aimP && e.pointerId === aimP.id) {
      const w = R.toWorld(e.clientX, e.clientY);
      aimP = null;
      shoot(w[0], w[1]);
    }
  });
  cv.addEventListener('pointercancel', () => {
    aimP = null;
  });
  cv.addEventListener('pointerleave', () => {
    if (poke && !poke.down) poke = null;
  });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    aimP = null;
  });
  for (const b of document.querySelectorAll('[data-k]')) {
    const k = b.dataset.k;
    const dn = e => {
        e.preventDefault();
        setTouch(true);
        AU.start();
        key[k] = 1;
        b.classList.add('dn');
        if (k === 'j' && sim) sim.input.jump = true;
        try {
          b.setPointerCapture(e.pointerId);
        } catch (_) {}
      },
      up = () => {
        key[k] = 0;
        b.classList.remove('dn');
      };
    b.addEventListener('pointerdown', dn);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  /* ---- 画面遷移 ---- */
  function iris(dir, cb) {
    irisDir = dir;
    irisCb = cb || null;
  }
  function show(s) {
    screen = s;
    for (const k of ['title', 'clear', 'map', 'end']) $(k).hidden = k !== s;
    hud.hidden = s !== 'play';
    document.documentElement.dataset.screen = s;
    hintKey = '~';
    layout();
  }
  function enter(i, then) {
    /* 絞りが閉じた状態で呼ぶ */
    const L = i === -2 ? ENDING : i < 0 ? TITLE : LV[i];
    if (i !== -2) lv = i;
    sim = null;
    loading = {
      t: 0,
      *gen() {
        const s = new N.Sim(L);
        if (i === -1) logo(s);
        yield;
        yield* R.load(L, s, i < 0 ? 12 + i : i);
        sim = s;
        R.camera(s, 0, R.w / R.h);
        R.face.op = 1;
      },
    };
    loading.it = loading.gen();
    loading.then = then;
    deadT = 0;
    aimP = kAim = null;
    AU.mood(L.mood || 0);
  }
  function go(i) {
    iris(-1, () => {
      show('play');
      enter(i, () => {
        hudStatic();
        iris(1);
      });
    });
  }
  function toTitle() {
    iris(-1, () =>
      enter(-1, () => {
        show('title');
        $('cont').hidden = save.open < 2;
        iris(1);
      }),
    );
  }
  function restart() {
    if (screen !== 'play' || irisDir) return;
    AU.play({ t: 'ui' });
    go(lv);
  }
  function again() {
    AU.play({ t: 'ui' });
    go(lv);
  }
  let mapFrom = 'play';
  function openMap() {
    if (irisDir) return;
    AU.play({ t: 'ui' });
    mapFrom = screen;
    drawMap();
    show('map');
    $('mapback').focus({ preventScroll: true });
  }
  function closeMap() {
    AU.play({ t: 'ui' });
    show(mapFrom === 'map' ? 'play' : mapFrom);
  }

  /* ---- 題字（流体で組む） ---- */
  const TITLE = {
    name: '題',
    noFol: true,
    mood: 0,
    depth: 0,
    ocu: [1108, 112],
    hz: 520,
    start: { x: 128, y: 420, n: 240 },
    light: [330, -150],
    solids: [
      [
        [-60, -100],
        [-60, 60],
        [60, 66],
        [150, 40],
        [196, -100],
      ],
      [
        [464, -100],
        [500, 30],
        [640, 58],
        [820, 30],
        [1000, 50],
        [1160, 34],
        [1340, 60],
        [1340, -100],
      ],
      [
        [-60, 0],
        [34, 80],
        [60, 300],
        [40, 480],
        [70, 600],
        [70, 820],
        [-60, 820],
      ],
      [
        [1340, 20],
        [1240, 90],
        [1216, 300],
        [1236, 460],
        [1210, 600],
        [1210, 820],
        [1340, 820],
      ],
      [
        [-60, 820],
        [-60, 600],
        [1340, 600],
        [1340, 820],
      ],
    ],
  };
  /* 結び: みんなのいる泉。歩ける */
  const ENDING = {
    name: '泉',
    mood: 3,
    depth: 100,
    bg: [0.5, 0.9, 0.62],
    ocu: [640, 60],
    hz: 500,
    noFol: true,
    pool: true,
    start: { x: 640, y: -10, n: 240 },
    light: [640, -150],
    solids: [
      [
        [-60, -100],
        [-60, 40],
        [120, 60],
        [360, 30],
        [560, 34],
        [574, -100],
      ],
      [
        [706, -100],
        [720, 34],
        [900, 30],
        [1160, 60],
        [1340, 40],
        [1340, -100],
      ],
      [
        [-60, 0],
        [40, 80],
        [64, 300],
        [40, 470],
        [-60, 480],
      ],
      [
        [1340, 0],
        [1240, 80],
        [1216, 300],
        [1240, 470],
        [1340, 480],
      ],
      [
        [-60, 470],
        [190, 476],
        [240, 490],
        [262, 540],
        [300, 600],
        [380, 632],
        [900, 632],
        [980, 600],
        [1018, 540],
        [1040, 490],
        [1090, 476],
        [1340, 470],
        [1340, 820],
        [-60, 820],
      ],
    ],
    water: [{ x: 250, y: 520, w: 780, h: 108 }],
    wild: [
      { x: 330, y: 470, n: 46 },
      { x: 450, y: 480, n: 88 },
      { x: 830, y: 480, n: 70 },
      { x: 945, y: 470, n: 40 },
      { x: 130, y: 440, n: 60 },
      { x: 1150, y: 440, n: 52 },
    ],
  };
  function logo(s) {
    const tall = R.w / R.h < 0.9,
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
    for (let y = 20; y < 700; y += N.SP * 0.87, row++)
      for (let x = 40 + ((row & 1) * N.SP) / 2; x < 1240; x += N.SP)
        if (d[((y | 0) * 1280 + (x | 0)) * 4 + 3] > 120) pts.push([x, y, 0]);
    s.addAnchored(pts.slice(0, 2700));
    if (tall) for (let i = 0; i < s.n; i++) if (s.own[i]) s.x[i] = s.px[i] = s.x[i] + 642;
  }

  /* ---- HUD ---- */
  let hudY = 500;
  function hudStatic() {
    hudY = LV[lv].drain.y;
    const L = LV[lv];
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
    hintKey = '~';
  }
  const KEYS = {
    move: ['← →', '左右のボタン'],
    jump: ['Space', 'はねる'],
    melt: ['↓ 長押し', 'とける 長押し'],
    spit: ['押してねらう', '画面を押す'],
    none: ['', ''],
  };
  function hudFrame() {
    const L = LV[lv],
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
    if (k !== hintKey) {
      hintKey = k;
      const e = $('hint');
      if (!k) e.classList.remove('in');
      else {
        const lab = h && KEYS[h.k] ? KEYS[h.k][touch ? 1 : 0] : '';
        e.innerHTML = short
          ? `${left + sim.delivered < L.drain.need ? 'からだが足りない' : 'これ以上は進めない'}${touch ? '' : ' <kbd>R</kbd>'} やりなおそう`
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
    const s = R.toScreen(D.x, hudY - 46),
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
  function onClear() {
    const v = sim.delivered,
      n = leaves(lv, v),
      old = save.best[lv] || 0;
    save.best[lv] = Math.max(old, v);
    save.open = Math.max(save.open, Math.min(TOTAL, lv + 2));
    store();
    clearInfo = { v, n };
    setTimeout(
      () =>
        iris(-1, () => {
          const last = LV[lv].final;
          if (last) {
            let t = 0,
              a = 0;
            LV.forEach((_, i) => {
              t += leaves(i, save.best[i] || 0);
              a += save.best[i] || 0;
            });
            $('endleaf').textContent = `${t} / ${TOTAL * 3}`;
            $('endvol').textContent = a;
            enter(-2, () => {
              show('end');
              iris(1);
            });
            return;
          }
          $('cname').textContent = LV[lv].name;
          $('cvol').textContent = v;
          $('ctot').textContent = sim.total;
          $('cleaf').innerHTML = [0, 1, 2]
            .map(
              i =>
                `<span style="animation-delay:${0.25 + i * 0.28}s" class="${i < n ? 'got' : ''}">${LEAF(i < n)}</span>`,
            )
            .join('');
          const nx = LV[lv].leaf[n];
          $('cnote').textContent = nx ? `あと ${nx - v} で、しずくがもう一つ` : 'これ以上ない、みごとな流れ';
          show('clear');
          for (let i = 0; i < n; i++) setTimeout(() => AU.play({ t: 'leaf', i }), 330 + i * 280);
          $('next').focus({ preventScroll: true });
        }),
      500,
    );
  }
  function drawMap() {
    $('shaft').innerHTML = LV.map((L, i) => {
      const lock = i >= save.open,
        b = save.best[i] || 0,
        n = leaves(i, b);
      return `<li style="--i:${i}"><button data-lv="${i}" ${lock ? 'disabled' : ''} class="${i === lv ? 'here' : ''}"><b>${LABEL[i]}</b><span>${lock ? '……' : L.name}<small>地下 ${L.depth}m${b ? `・${b}` : ''}</small></span><em aria-label="しずく ${n} つ">${[0, 1, 2].map(k => LEAF(k < n)).join('')}</em></button></li>`;
    }).join('');
  }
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
    go(lv + 1);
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

  /* ---- ループ ---- */
  function layout() {
    if (R) {
      const st = $('stage');
      const portrait = innerWidth / innerHeight < 0.9;
      st.classList.toggle('pad', portrait && touch && screen === 'play');
      if (R.size() && sim) R.camera(sim, 0, R.w / R.h);
    }
  }
  addEventListener('resize', layout);
  document.addEventListener('visibilitychange', () => {
    if (AU.ctx) document.hidden ? AU.ctx.suspend() : AU.ctx.resume();
  });
  function inputs(dt) {
    if (N.noInput) return;
    const I = sim.input,
      act = playing();
    I.mx = act && !kAim ? (key.r ? 1 : 0) - (key.l ? 1 : 0) : 0;
    I.melt = !!(act && key.m && !kAim);
    let ax,
      ay,
      on = false;
    if (kAim) {
      kAim.x += ((key.r ? 1 : 0) - (key.l ? 1 : 0)) * 420 * dt;
      kAim.y += ((key.m ? 1 : 0) - (key.u ? 1 : 0)) * 420 * dt;
      ax = sim.core.x + kAim.x;
      ay = sim.core.y + kAim.y;
      on = true;
    } else if (aimP) {
      const w = R.toWorld(aimP.cx, aimP.cy);
      ax = w[0];
      ay = w[1];
      on = true;
    }
    const C = sim.core;
    if (on && screen === 'play' && sim.melt < 0.5 && Math.hypot(ax - C.x, ay - C.y) > C.r * 0.9) {
      const a = N.aimSpit(ax - C.x, ay - C.y, C.r),
        d = [];
      let x = C.x + a.ox,
        y = C.y + a.oy,
        vx = a.vx,
        vy = a.vy;
      for (let i = 0; i < 180 && d.length < 22; i++) {
        x += vx / 120;
        y += vy / 120;
        vy += N.SPITG / 120;
        if (sim.sdf(x, y) < 14 && i > 12) break;
        const hit = sim.plates.some(p => Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y + 8) < 14);
        if (hit) break;
        if (i > 7 && i % 9 === 0 && d.length < 21)
          d.push([
            x,
            y,
            (4.3 - d.length * 0.07) * Math.max(1, (R.view[2] / R.cv.clientWidth) * 0.9),
            C.n > 78 ? 0.95 : 0.3,
          ]);
      }
      d.push([x, y, 17, C.n > 78 ? -1 : -0.35]);
      ctl.dots = d;
      const l = Math.hypot(ax - C.x, ay - C.y);
      ctl.aim = [(ax - C.x) / l, (ay - C.y) / l];
    } else ctl.dots = ctl.aim = null;
    if (screen === 'title') {
      if (poke) {
        poke.t -= dt * 2;
        if (poke.t <= 0 && !poke.down) poke = null;
        else {
          poke.vx *= 0.9;
          poke.vy *= 0.9;
        }
      }
      sim.poke = poke;
    }
  }
  function step(dt) {
    if (loading) {
      const t0 = performance.now();
      let r;
      do {
        r = loading.it.next();
      } while (!r.done && performance.now() - t0 < 9);
      if (r.done) {
        const f = loading.then;
        loading = null;
        f && f();
      }
      return;
    }
    if (irisDir) {
      irisT = Math.max(0, Math.min(1, irisT + irisDir * dt * 1.7));
      if (irisT === 0 || irisT === 1) {
        irisDir = 0;
        const c = irisCb;
        irisCb = null;
        if (c) c();
      }
    }
    if (!sim) return;
    inputs(dt);
    const run = screen === 'play' || screen === 'title' || screen === 'end';
    if (run) {
      acc += dt;
      let k = 0;
      while (acc >= N.SUB && k < 5) {
        sim.step();
        acc -= N.SUB;
        k++;
      }
      if (k === 5) acc = 0;
      for (const e of sim.events) {
        R.event(e, sim);
        if (screen === 'play' || e.t === 'jump' || e.t === 'land') AU.play(e);
        if (e.t === 'clear' && screen === 'play') {
          onClear();
        }
        if (e.t === 'fail') {
          AU.play(e);
          setTimeout(() => screen === 'play' && sim && sim.failed && go(lv), 700);
        }
        if (e.t === 'land' && e.v > 420 && !still.matches) R.cam.shake = 1.6;
      }
      sim.events.length = 0;
      R.tick(dt, sim, ctl);
      if (screen === 'play') {
        AU.frame(sim);
        hudFrame();
      } else AU.frame(sim);
    }
    R.camera(sim, dt, R.w / R.h, ctl.aim);
  }
  function draw() {
    if (!sim || !R.fg) return;
    const D = sim.drain,
      a = R.w / R.h,
      C = sim.core;
    let c = irisDir < 0 && sim.done && D ? R.toScreen(D.x, D.y) : R.toScreen(C.n ? C.x : 640, C.n ? C.y : 360);
    c = [Math.max(0.05, Math.min(0.95, c[0])), Math.max(0.05, Math.min(0.95, c[1]))];
    const e = irisT * irisT * (3 - 2 * irisT);
    R.iris = [c[0], c[1], e * (a + 0.6), irisT < 1 ? 1 : 0];
    R.frame(sim, Math.min(1, acc / N.SUB), ctl);
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (N.manual) return;
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (document.hidden) return;
    step(dt);
    draw();
    if (!loading && sim && !irisDir) {
      slow += dt > 0.026 ? 1 : dt < 0.019 ? -1 : 0;
      slow = Math.max(0, slow);
      if (slow > 70 && R.quality > 0.5) {
        R.quality -= 0.17;
        slow = 0;
        layout();
      }
    }
  }
  R_init();
  async function R_init() {
    document.documentElement.classList.toggle('touch', touch);
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('900 200px "Nururi"', 'ぬるり'),
          document.fonts.load('500 20px "Nururi"', 'あ'),
        ]),
        new Promise(r => setTimeout(r, 2500)),
      ]);
    } catch (e) {}
    try {
      R = new N.Renderer(cv);
    } catch (e) {
      $('nogl').hidden = false;
      $('boot').hidden = true;
      console.error(e);
      return;
    }
    R.onDrip = x => AU.play({ t: 'drip', x });
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      location.reload();
    });
    window.__game = {
      step,
      draw,
      get sim() {
        return sim;
      },
      R,
      go,
      show,
      get screen() {
        return screen;
      },
      key,
      ctl,
      get loading() {
        return !!loading;
      },
      save,
      setAim: a => {
        aimP = a;
      },
      shoot,
    };
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ lv, screen, save }));
    const boot = d => {
      if (d && d.save) save = d.save;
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
    };
    if (hot && hot.ready) hot.ready(boot);
    else boot(hot && hot.data);
  }
})();
