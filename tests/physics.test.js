// The ball: does it go where it was aimed, and is a goal only ever a goal?
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newKeeper } = require('./play.js');
const P = PS.physics, GOAL = PS.GOAL, R = PS.BALL.r, D = PS.DISTANCE;

const kicked = (distance, x, y, speed, spin) => {
  const v = P.solve({ x: 0, y: R, z: distance }, { x, y, z: 0 }, speed, spin);
  return v && Object.assign(P.newBall(0, R, distance), { vx: v.vx, vy: v.vy, vz: v.vz, sx: spin.x, sy: spin.y, sz: spin.z, asleep: false });
};
function roll(ball, seconds) { const events = []; for (let t = 0; t < seconds; t += P.STEP) P.step(ball, P.STEP, events); return events; }

test('a kick lands where it was aimed, from every distance, straight or bent', () => {
  let shots = 0, worst = 0;
  for (let d = D.min; d <= D.max; d += D.step) for (const x of [-3.5, 0, 2.2]) for (const y of [0.14, 1.2, 2.3]) for (const speed of [18, 26, 34]) for (const bend of [-80, 0, 45]) {
    const ball = kicked(d, x, y, speed, { x: 0, y: bend, z: 0 }), at = ball && P.crossing(ball, 0, false);
    assert.ok(at, `no way to kick it to ${x}, ${y} from ${d} m at ${speed} m/s`);
    worst = Math.max(worst, Math.hypot(at.x - x, at.y - y)); shots++;
  }
  assert.ok(shots > 4000); assert.ok(worst < 0.03, `${(worst * 100).toFixed(1)} cm off`);
});

test('a ball between the posts is a goal and stays in the net', () => {
  for (const d of [6, 11, 20, 35]) for (const x of [-3.4, -1, 0, 2, 3.4]) for (const y of [0.13, 1.2, 2.2]) for (const speed of [20, 34]) {
    const ball = kicked(d, x, y, speed, { x: 0, y: 0, z: 0 }); roll(ball, 6);
    assert.ok(ball.goal, `${x}, ${y} from ${d} m should be a goal`);
    assert.ok(ball.inside && Math.abs(ball.x) < GOAL.half + 0.5 && ball.z > -GOAL.depthBottom - 0.6 && ball.y < GOAL.height + 0.3, `went through the net: ${ball.x}, ${ball.y}, ${ball.z}`);
  }
});

test('wide, over and off the frame are not goals', () => {
  for (const d of [6, 11, 20, 35]) for (const [x, y] of [[4.2, 1], [-4.2, 0.3], [0, 2.9], [3, 3.3], [-5, 3]]) {
    const ball = kicked(d, x, y, 28, { x: 0, y: 0, z: 0 }); roll(ball, 5);
    assert.ok(!ball.goal, `${x}, ${y} from ${d} m is not a goal`);
  }
  const post = kicked(11, GOAL.half + GOAL.post, 1, 28, { x: 0, y: 0, z: 0 }), bar = kicked(11, 1, GOAL.height + GOAL.post, 28, { x: 0, y: 0, z: 0 });
  assert.ok(roll(post, 2).some(e => e.type === 'post')); assert.ok(roll(bar, 2).some(e => e.type === 'bar'));
});

test('the ball never falls through the grass or turns into nonsense', () => {
  const rnd = seeded(4);
  for (let i = 0; i < 300; i++) {
    const ball = Object.assign(P.newBall((rnd() - 0.5) * 12, R + rnd() * 3, rnd() * 20 - 3), { vx: (rnd() - 0.5) * 60, vy: (rnd() - 0.5) * 40, vz: (rnd() - 0.5) * 80, sy: (rnd() - 0.5) * 200, asleep: false });
    for (let t = 0; t < 4; t += P.STEP) { P.step(ball, P.STEP, null); assert.ok(ball.y >= R - 1e-9 && [ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz].every(Number.isFinite)); }
  }
});

test('a shot is the same on a slow phone and a fast monitor', () => {
  const at = fps => {
    const duel = new PS.duel.Duel(newKeeper()); duel.place(20); duel.strike(duel.kick(3.3, 1.9, 28, { x: 0, y: 60, z: 0 }));
    let t = 0; while (!duel.result && t < 5) { duel.update(1 / fps, 1, 0); t += 1 / fps; }
    return { result: duel.result, t };
  };
  const slow = at(24), fast = at(240); assert.equal(slow.result, 'goal'); assert.equal(fast.result, 'goal'); assert.ok(Math.abs(slow.t - fast.t) < 0.06);
});
