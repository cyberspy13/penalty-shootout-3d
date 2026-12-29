// Is it fair when you shoot? Fires hundreds of shots at the AI goalkeeper.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newKeeper, takeShot } = require('./play.js');
const keeper = newKeeper(), bell = PS.ai.bell, N = 220, LEVELS = Object.keys(PS.LEVELS);
const SHOTS = {
  corner: r => ({ x: (r() < 0.5 ? -1 : 1) * 3.15, y: r() < 0.6 ? 0.35 : 1.95, power: 0.68, err: 0.18 }),
  average: r => ({ x: (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.7), y: 0.3 + r() * 1.7, power: 0.35 + r() * 0.5, err: 0.25 }),
  soft: r => ({ x: (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.7), y: 0.3 + r() * 1.7, power: 0, err: 0.25 })
};

// The share of shots that went in.
const known = {};
function scored(level, distance, kind) {
  const id = level + distance + kind; if (id in known) return known[id];
  const rnd = seeded(3 + distance * 10); let goals = 0;
  for (let i = 0; i < N; i++) {
    const s = SHOTS[kind](rnd), shot = takeShot({ level, distance, rnd, keeper, x: s.x + bell(rnd, s.err), y: Math.max(0.15, s.y + bell(rnd, s.err)), power: s.power, bend: (rnd() - 0.5) * 0.8 });
    if (shot.result === 'goal') goals++;
  }
  return known[id] = goals / N;
}

test('the AI goalkeeper gets better with each level', () => {
  const [e, m, h] = LEVELS.map(l => scored(l, 11, 'average')); assert.ok(e > m + 0.05 && m > h + 0.04, `${e} ${m} ${h}`);
});
test('you can score from every distance on every level, but never every time', () => {
  for (const level of LEVELS) for (const d of [6, 11, 16.5, 25, 35]) { const g = scored(level, d, 'corner'); assert.ok(g > 0.12 && g < 0.985, `${level} ${d} m: ${g}`); }
});
test('a penalty is easier than a long shot', () => { for (const level of LEVELS) assert.ok(scored(level, 11, 'corner') > scored(level, 25, 'corner') + 0.08, level); });
test('hitting it firmly beats rolling it in', () => { assert.ok(scored('medium', 11, 'average') > scored('medium', 11, 'soft') + 0.05, `${scored('medium', 11, 'average')} ${scored('medium', 11, 'soft')}`); });
