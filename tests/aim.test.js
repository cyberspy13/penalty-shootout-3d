// Swipes: does the goalkeeper dive where you swipe, and does the shot go the way you drew it?
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS } = require('./play.js');
const A = PS.aim, SIZE = 390;

// A finger going from 0,0 to dx, dy (right and down are positive), bowed out to one side.
function finger(dx, dy, ms, bow = 0, n = 14) {
  const l = Math.hypot(dx, dy), out = [];
  for (let i = 0; i <= n; i++) { const k = i / n, o = Math.sin(k * Math.PI) * bow; out.push({ x: dx * k - dy / l * o, y: dy * k + dx / l * o, t: ms * k }); }
  return out;
}

test('you dive where you swipe', () => {
  const dive = (x, y) => A.diveFromSwipe(x, y, SIZE, 2);
  assert.ok(dive(90, 0).right > 3); assert.ok(dive(-90, 0).right < -3);
  assert.ok(Math.abs(dive(0, -90).right) < 0.1 && dive(0, -90).y > 2.1, 'straight up');
  assert.ok(Math.abs(dive(0, 90).right) < 0.1 && dive(0, 90).y < 0.3, 'straight down');
  for (const s of [-1, 1]) { const up = dive(64 * s, -64), down = dive(64 * s, 64); assert.ok(up.right * s > 3 && up.y > 2, 'top corner'); assert.ok(down.right * s > 3 && down.y < 0.4, 'bottom corner'); }
});

test('every direction gives a dive on that side, whether or not the ball has been kicked', () => {
  for (let a = 0; a < 360; a += 5) for (const ball of [null, { right: 2.8, y: 0.4 }, { right: -1, y: 2 }, { right: 0, y: 1 }]) {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), d = A.diveFromSwipe(c * 80, -s * 80, SIZE, 2, ball);
    if (Math.abs(c) > 0.05) assert.equal(Math.sign(d.right), Math.sign(c), `${a} degrees`);
    if (Math.abs(s) > 0.05) assert.equal(Math.sign(d.y - A.DIVE.middle), Math.sign(s), `${a} degrees`);
    const tiny = 1e-9; assert.ok(Math.abs(d.right) <= A.DIVE.side + tiny && d.y >= A.DIVE.bottom - tiny && d.y <= A.DIVE.top + tiny);
  }
});

test('a swipe towards the ball reaches it', () => {
  for (const [right, y] of [[3.2, 0.3], [-3.2, 2.0], [1.6, 0.6], [-1.4, 1.7], [2.4, 1.0], [3.3, 1.2]]) {
    const d = A.diveFromSwipe(right * 25, -(y - A.DIVE.middle) * 25, SIZE, 2, { right, y });
    assert.ok(Math.hypot(d.right - right, d.y - y) < 0.6, `${right}, ${y} became ${d.right.toFixed(2)}, ${d.y.toFixed(2)}`);
  }
});

test('a touch without movement is not a swipe', () => {
  assert.equal(A.diveFromSwipe(3, 2, SIZE, 0.1), null); assert.equal(A.readSwipe([{ x: 5, y: 5, t: 0 }], SIZE), null);
});

test('a faster swipe is a harder shot', () => {
  const kmh = ms => A.kickSpeed(A.readSwipe(finger(40, -260, ms), SIZE).power, 11) * 3.6;
  assert.ok(kmh(120) > kmh(300) + 15 && kmh(300) > kmh(700) + 10, [120, 300, 700].map(kmh).join()); assert.ok(kmh(120) < 125 && kmh(2000) > 55);
});

test('an ordinary flick goes where you aimed, only the very fastest are a little wild', () => {
  const swipe = ms => { const p = A.readSwipe(finger(40, -240, ms), SIZE).power; return { power: p, off: A.kickSpread(p, 11) }; };
  for (const ms of [170, 220, 300]) { const s = swipe(ms); assert.ok(s.power > 0.25 && s.power < 0.8 && s.off < 0.03, `${ms} ms: ${JSON.stringify(s)}`); }
  assert.ok(swipe(80).power === 1 && swipe(80).off > 0.2);
});

test('holding still first does not make it a slow swipe', () => {
  const quick = finger(40, -260, 200), waited = [{ x: 0, y: 0, t: -900 }, ...quick.map(p => ({ ...p }))];
  assert.ok(Math.abs(A.readSwipe(quick, SIZE).power - A.readSwipe(waited, SIZE).power) < 0.12);
});

test('a curved swipe bends the shot, a straight one does not', () => {
  assert.equal(A.readSwipe(finger(60, -260, 220), SIZE).bend, 0);
  const one = A.readSwipe(finger(0, -260, 220, 50), SIZE).bend, other = A.readSwipe(finger(0, -260, 220, -50), SIZE).bend;
  assert.ok(Math.abs(one) > 0.4 && Math.abs(one + other) < 0.02, `${one} and ${other}`);
  // The ball sets off on the side the finger bowed out to, and still ends up in the same place.
  const P = PS.physics, right = Math.max(one, other), bow = one > other ? 50 : -50, path = finger(0, -260, 220, bow);
  const v = P.solve({ x: 0, y: 0.11, z: 20 }, { x: 0, y: 1.2, z: 0 }, 26, A.kickSpin(right, 0.5));
  assert.equal(Math.sign(v.vx), Math.sign(path[7].x), 'swerves the way it was drawn');
});

test('phones, tablets and monitors feel the same', () => {
  const on = size => A.readSwipe(finger(size * 0.15, -size * 0.6, 220, size * 0.1), size), a = on(320), b = on(1200);
  assert.ok(Math.abs(a.power - b.power) < 0.02 && Math.abs(a.bend - b.bend) < 0.02);
});
