// Is it fair when you are in goal? Plays it with made-up people: shaky fingers, slow or quick reactions,
// and now and then the wrong side.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newKeeper, faceShot } = require('./play.js');
const keeper = newKeeper(), bell = PS.ai.bell, N = 200;
const PEOPLE = { beginner: { react: 0.60, wobble: 20, wrong: 0.12 }, normal: { react: 0.48, wobble: 14, wrong: 0.07 }, skilled: { react: 0.37, wobble: 9, wrong: 0.03 } };

// The share of shots that did not go in.
const known = {};
function kept(level, distance, who) {
  const id = level + distance + who; if (id in known) return known[id];
  const p = PEOPLE[who], rnd = seeded(5 + distance); let good = 0;
  for (let i = 0; i < N; i++) {
    const shot = faceShot({ level, distance, rnd, keeper, decide: s => {
      const m = s.kick.meeting || s.plan, right = -m.x, y = m.y; if (Math.abs(right) < 0.62) return null;
      let a = Math.atan2(y - 1, Math.abs(right)); if (rnd() < 0.5) a = y < 0.7 ? -0.62 : y > 1.5 ? 0.62 : 0;      // a bold diagonal
      a += bell(rnd, p.wobble * Math.PI / 180);
      const side = (rnd() < p.wrong ? -1 : 1) * Math.sign(right), d = PS.aim.diveFromSwipe(Math.cos(a) * side * 60, -Math.sin(a) * 60, 390, 2, { right, y });
      return { at: p.react + bell(rnd, 0.05), right: d.right, y: d.y };
    } });
    if (shot.result !== 'goal') good++;
  }
  return known[id] = good / N;
}

test('each level is harder than the one before', () => {
  for (const who of ['beginner', 'normal']) { const [e, m, h] = ['easy', 'medium', 'hard'].map(l => kept(l, 11, who)); assert.ok(e > m + 0.05 && m > h + 0.1, `${who}: ${e} ${m} ${h}`); }
});
test('getting better pays off on every level', () => {
  for (const level of Object.keys(PS.LEVELS)) { const a = kept(level, 11, 'beginner'), b = kept(level, 11, 'skilled'); assert.ok(b > a + 0.1, `${level}: ${a} to ${b}`); }
});
test('easy is kind to beginners and hard still beats good players', () => {
  assert.ok(kept('easy', 11, 'beginner') > 0.6); const best = kept('hard', 11, 'skilled'); assert.ok(best > 0.4 && best < 0.9, best);
});
test('shots from close by are harder to stop', () => { assert.ok(kept('medium', 6, 'normal') < kept('medium', 11, 'normal') - 0.2); });

test('the AI mixes up its shots', () => {
  const rnd = seeded(8), sides = []; for (let i = 0; i < 2000; i++) sides.push(PS.ai.planShot('medium', 11, rnd, sides).side);
  const share = s => sides.filter(v => v === s).length / sides.length;
  assert.ok(share(-1) > 0.35 && share(1) > 0.35 && share(0) > 0.05, [-1, 0, 1].map(share).join());
  for (let i = 2; i < sides.length; i++) assert.ok(!(sides[i] && sides[i] === sides[i - 1] && sides[i] === sides[i - 2]), 'three times the same side');
});
