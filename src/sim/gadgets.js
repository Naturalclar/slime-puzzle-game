import { WATER } from './constants.js';

/* 石皿・水車・扉・湧き水・ゴールの器の状態を進める */
export function updateGadgets(S, dt) {
  const setGate = (id, v) => {
    for (const g of S.gates)
      if (g.id === id) {
        g.cnt += v;
        const t = Math.min(1, g.cnt / (g.count || 1));
        if (g.count && t < 1) continue;
        g.target = Math.max(g.target, t);
        if (g.count) g.auto = 1;
      }
  };
  for (const g of S.gates) {
    g.target = g.auto || 0;
    g.cnt = 0;
  }
  for (const p of S.plates) {
    let load = (p.wn || 0) * (p.wk || 2.2);
    if (p.touch) for (const c of p.touch) if (S.comps[c]) load += S.comps[c].n;
    p.load += (load - p.load) * 0.06;
    const was = p.on;
    const goal = Math.min(1, p.load / p.need);
    p.press += (goal - p.press) * 0.12;
    if (p.load >= p.need * 0.97) p.on = true;
    else if (p.load < p.need * 0.8 && !p.latch) p.on = false;
    if (p.on !== was) S.events.push({ t: p.on ? 'plateOn' : 'plateOff', x: p.x, y: p.y });
    if (p.on) setGate(p.gate, 1);
  }
  for (const w of S.wheels) {
    w.w += (w.tq || 0) * 0.000028;
    w.w *= 0.994;
    w.w = Math.max(-7, Math.min(7, w.w));
    w.a += w.w * dt;
    const pt = w.turn;
    w.turn = Math.min(w.need, w.turn + Math.abs(w.w) * dt * (Math.abs(w.w) > 0.25 ? 1 : 0));
    if (Math.floor(pt * 1.9) !== Math.floor(w.turn * 1.9))
      S.events.push({ t: 'tick', x: w.x, y: w.y, k: w.turn / w.need });
    if (pt < w.need && w.turn >= w.need) S.events.push({ t: 'plateOn', x: w.x, y: w.y });
    setGate(w.gate, w.turn / w.need);
  }
  for (const b of S.beams) {
    b.w += (b.tq || 0) * 0.0000165 - b.a * (b.back || 0.02);
    b.w *= 0.985;
    b.a += b.w * dt;
    if (b.a > b.max) {
      b.a = b.max;
      b.w *= -0.2;
    }
    if (b.a < -b.max) {
      b.a = -b.max;
      b.w *= -0.2;
    }
  }
  for (const g of S.gates) {
    const o = g.open,
      sp = (g.target > g.open ? g.speed : g.close || 0.35) * dt;
    g.open += Math.max(-sp, Math.min(sp, g.target - g.open));
    const mv = Math.abs(g.open - o) > 1e-5;
    if (mv && !g.mv) S.events.push({ t: 'gate', x: g.x + g.w / 2, y: g.y });
    g.mv = mv;
  }
  for (const s of S.springs) {
    s.on =
      !s.gate || S.gates.some(g => g.id === s.gate && g.open > 0.5) || S.plates.some(p => p.gate === s.gate && p.on);
    if (!s.on || s.given >= s.total) continue;
    s.acc += s.rate * dt;
    while (s.acc >= 1 && s.given < s.total) {
      s.acc--;
      s.given++;
      const i = S.add(s.x + (S.rnd() - 0.5) * s.w, s.y + (S.rnd() - 0.5) * 4, WATER, 0);
      if (i >= 0) {
        S.vx[i] = s.vx + (S.rnd() - 0.5) * 20;
        S.vy[i] = s.vy;
      }
    }
  }
  const D = S.drain;
  if (D) {
    D.touch = Math.max(0, (D.touch || 0) - 1);
    const near = D.touch > 0;
    D.near += ((near ? 1 : 0) - D.near) * 0.08;
    const ok = S.core.n + S.delivered >= D.need;
    D.ok = ok;
    const want = ok && (near || S.delivered > 0) ? 1 : 0;
    if (want && D.open < 0.5 && D.open + 0.03 >= 0.5) S.events.push({ t: 'drain', x: D.x, y: D.y });
    D.open += Math.max(-0.03, Math.min(0.03, want - D.open));
  }
}
