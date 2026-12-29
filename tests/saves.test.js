// The goalkeeper and the ball: a good dive is always rewarded, and a saved ball never sneaks in.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newKeeper, faceShot, takeShot } = require('./play.js');
const keeper = newKeeper(), straight = { x: 0, y: 0, z: 0 };

for (const level of Object.keys(PS.LEVELS)) test(`a perfect dive saves every part of the goal (${level})`, () => {
  const rnd = seeded(11), missed = [];
  for (const side of [-1, 1]) for (const x of [0.5, 0.9, 1.3, 1.7, 2.1, 2.5, 2.9, 3.2, 3.4]) for (const y of [0.13, 0.3, 0.6, 1.0, 1.4, 1.8, 2.1, 2.3]) {
    const to = PS.aim.diveTo(-x * side, y), shot = faceShot({ level, distance: 11, rnd, keeper, plan: { x: x * side, y, speed: 24, spin: straight, side }, decide: () => ({ at: 0.3, right: to.right, y: to.y }) });
    if (shot.result === 'goal') missed.push(`${x * side}, ${y}`);
  }
  assert.deepEqual(missed, []);
});

test('diving the wrong way lets it in', () => {
  const rnd = seeded(5);
  for (const level of Object.keys(PS.LEVELS)) for (const x of [-2.8, 2.8]) for (const y of [0.3, 1.8]) {
    assert.equal(faceShot({ level, distance: 11, rnd, keeper, plan: { x, y, speed: 24, spin: straight, side: Math.sign(x) }, decide: () => ({ at: 0.2, right: x, y: 1 }) }).result, 'goal');
  }
});

test('standing still stops a ball that comes straight at you, and nothing in the corners', () => {
  const rnd = seeded(6), at = (x, y) => faceShot({ level: 'medium', distance: 11, rnd, keeper, plan: { x, y, speed: 24, spin: straight, side: 0 } }).result;
  for (const x of [-0.4, 0, 0.4]) for (const y of [0.3, 1, 1.7]) assert.notEqual(at(x, y), 'goal', `${x}, ${y}`);
  for (const x of [-3, 3]) assert.equal(at(x, 0.4), 'goal');
});

// Hundreds of careless dives and shots from everywhere. Whatever was called out must be true five seconds later.
test('a touched ball never ends up as a goal, from any distance', () => {
  const rnd = seeded(21), levels = Object.keys(PS.LEVELS), count = {}; let touched = 0;
  for (let i = 0; i < 700; i++) {
    const level = levels[i % 3], distance = 6 + rnd() * 29, mine = i % 2 === 0;
    const shot = mine ? faceShot({ level, distance, rnd, keeper, decide: s => ({ at: rnd() * 0.6, right: -s.plan.x + (rnd() - 0.5) * 1.6, y: Math.max(0.2, s.plan.y + (rnd() - 0.5) * 1.2) }) })
      : takeShot({ level, distance, rnd, keeper, x: (rnd() - 0.5) * 7.6, y: 0.2 + rnd() * 2.3, power: rnd(), bend: (rnd() - 0.5) * 2 });
    const { duel, result } = shot; count[result] = (count[result] || 0) + 1;
    assert.notEqual(result, 'none', `no result from ${distance.toFixed(1)} m`);
    if (result !== 'save' && result !== 'catch') continue;
    touched++; for (let t = 0; t < 5; t += 1 / 60) { keeper.update(1 / 60, null); duel.update(1 / 60, 1, 0); assert.ok(!duel.ball.goal, `a ${result} on ${level} from ${distance.toFixed(1)} m went in after ${t.toFixed(2)} s`); }
  }
  assert.ok(touched > 150, JSON.stringify(count));
});
