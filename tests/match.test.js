// Matches: the rules, and your controls in every position.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newMatch, FRAME } = require('./play.js'), M = PS.match, LEN = PS.PITCH.length, HALF = PS.PITCH.halfWidth, hyp = Math.hypot;

const finite = m => [m.ball.x, m.ball.y, m.ball.z, m.ball.vx, m.ball.vy, m.ball.vz, ...m.players.flatMap(p => [p.x, p.z, p.vx, p.vz, p.yaw])].every(Number.isFinite);
// Let time pass. until: stop as soon as this is true. each: called before every picture.
function pass(m, seconds, until, each) { const seen = []; for (let t = 0; t < seconds; t += FRAME) { if (each) each(m, t); seen.push(...m.update(FRAME).map(e => Object.assign({}, e))); if (until && until(m)) break; } return seen; }
function begin(o) { const m = newMatch(o); pass(m, 5, () => m.phase === 'play'); return m; }
const others = (m, keep) => m.players.filter(p => !keep.includes(p));
// Everyone except these stands in the far corner, so that only they matter.
function clearPitch(m, keep) { others(m, keep).forEach((p, i) => { p.x = -HALF + 1 + (i % 5); p.z = LEN / 2 + i * 0.8 - 8; p.vx = p.vz = 0; }); }
function put(p, x, z) { p.x = x; p.z = z; p.vx = p.vz = 0; p.act = null; p.stun = 0; }
function giveBall(m, p) { Object.assign(m.ball, { x: p.x, y: PS.BALL.r, z: p.z + p.team.dir * 0.5, vx: 0, vy: 0, vz: 0, asleep: false, inside: false, goal: false }); m.pass = m.shot = null; m.owner = null; m.take(p); m.phase = 'play'; }

test('there are two clubs, and eleven different positions with one goalkeeper', () => {
  assert.deepEqual(Object.values(PS.CLUBS).map(c => c.name), ['Man City', 'Man United']);
  for (const c of Object.values(PS.CLUBS)) { assert.ok(c.sponsor && c.maker); for (const kit of [c.kit, c.keeper]) assert.equal(PS.CLUBS[kit.club].name, c.name); }
  assert.equal(PS.FORMATION.length, 11); assert.equal(new Set(PS.FORMATION.map(f => f.id)).size, 11); assert.equal(new Set(PS.FORMATION.map(f => f.number)).size, 11);
  const m = newMatch({ you: 'LW', rnd: seeded(1) }); assert.equal(m.players.length, 22); assert.equal(m.players.filter(p => p.keeper).length, 2); assert.equal(m.players.filter(p => p.you).length, 1); assert.equal(m.you.team.id, 0); assert.equal(m.you.role.name, 'Left winger');
});

test('every position can be played: you go where you steer', () => {
  for (const f of PS.FORMATION) for (const dir of [-1, 1]) {
    const m = begin({ you: f.id, rnd: seeded(7) }), p = m.you; clearPitch(m, [p]); put(p, 0, f.id === 'GK' ? M.goalOf(p.team) + p.team.dir * 6 : LEN / 2); m.owner = null; put(m.players[21], -20, LEN / 2); giveBall(m, m.players[21]);
    const x = p.x; pass(m, 1, null, () => m.steer(dir, 0, false)); assert.ok((p.x - x) * dir > 3, `${f.id} moved ${(p.x - x).toFixed(1)} m`);
  }
});

test('sprinting is faster and makes you tired', () => {
  const run = sprint => { const m = begin({ you: 'ST', rnd: seeded(3) }), p = m.you; clearPitch(m, [p]); put(p, 0, 80); pass(m, 1.5, null, () => m.steer(0, -1, sprint)); return { v: hyp(p.vx, p.vz), energy: p.energy, m }; };
  const slow = run(false), fast = run(true); assert.ok(fast.v > slow.v * 1.15); assert.ok(fast.energy < 0.9 && slow.energy > 0.95);
  pass(fast.m, 8, null, m => m.steer(Math.sin(m.time), Math.cos(m.time), true)); assert.ok(fast.m.puffed, 'nobody can sprint forever');
});

test('random buttons and steering never break anything, in any position', () => {
  for (const [i, f] of PS.FORMATION.entries()) {
    const rnd = seeded(90 + i), m = newMatch({ you: f.id, rnd: seeded(20 + i), level: ['easy', 'medium', 'hard'][i % 3] }); let a = 0;
    pass(m, 50, null, () => { if (rnd() < 0.05) a = rnd() * 7; m.steer(Math.sin(a), Math.cos(a), rnd() < 0.5); if (rnd() < 0.06) m.press(['pass', 'shoot', 'tackle'][Math.floor(rnd() * 3)], rnd()); if (f.id === 'GK' && rnd() < 0.02) m.dive(m.you, rnd() * 6 - 3, rnd() * 2.2, 1, 0.4); if (!finite(m)) assert.fail(f.id); });
  }
});

test('a pass goes to the team mate you point at', () => {
  let good = 0; const n = 12;
  for (let i = 0; i < n; i++) {
    const m = begin({ you: 'RCM', rnd: seeded(300 + i) }), p = m.you, [a, b] = [m.teams[0].players[9], m.teams[0].players[10]], d = p.team.dir, z = LEN / 2; clearPitch(m, [p, a, b]); put(p, 0, z); put(a, 9, z + d * 9); put(b, -9, z + d * 9); giveBall(m, p);
    const to = i % 2 ? a : b, x = to.x > 0 ? 0.7 : -0.7; m.steer(x, d * 0.7, false); pass(m, 0.1); assert.equal(m.receiver.id, to.id); assert.equal(m.press('pass'), 'pass'); pass(m, 2.5, () => m.owner && m.owner !== p); if (m.owner === to) good++;
    assert.equal(m.yours.passes, 1);
  }
  assert.ok(good >= n - 1, `${good} of ${n} arrived`);
});

test('a shot goes to the side you point at, and harder when you hold the button longer', () => {
  const speeds = [];
  for (const side of [-1, 1]) for (const power of [0.15, 0.9]) for (let i = 0; i < 4; i++) {
    const m = begin({ you: 'ST', rnd: seeded(500 + i) }), p = m.you, d = p.team.dir, line = M.target(p.team); clearPitch(m, [p]); put(m.teams[1].players[0], 20, line - d * 30); put(p, 0, line - d * 15); giveBall(m, p);
    m.steer(side * 0.45, d * 0.9, false); pass(m, 0.05); assert.equal(m.press('shoot', power), 'shoot'); pass(m, 0.3, () => m.shot); assert.ok(m.shot && m.shot.by === p); speeds.push([power, hyp(m.ball.vx, m.ball.vy, m.ball.vz)]);
    pass(m, 3, () => m.ball.inside || Math.abs(m.ball.z - line) < 0.5 || m.phase !== 'play'); assert.equal(Math.sign(m.ball.x), side, 'the ball went to the other side'); assert.ok(Math.abs(m.ball.x) < 5.5);
  }
  const mean = k => { const l = speeds.filter(s => s[0] === k).map(s => s[1]); return l.reduce((a, b) => a + b) / l.length; }; assert.ok(mean(0.9) > mean(0.15) + 5);
});

test('your goals and assists are counted', () => {
  let scored = 0, helped = 0;
  for (let i = 0; i < 10; i++) {
    const m = begin({ you: 'ST', rnd: seeded(700 + i) }), p = m.you, d = p.team.dir, line = M.target(p.team); clearPitch(m, [p]); put(m.teams[1].players[0], 20, line - d * 30); put(p, 1, line - d * 9); giveBall(m, p); m.steer(0, d, false); pass(m, 0.05); m.press('shoot', 0.3); pass(m, 2, () => m.phase === 'goal'); if (m.phase !== 'goal') continue;
    scored++; assert.equal(m.teams[0].score, 1); assert.equal(m.yours.goals, 1); assert.equal(m.scorer.id, p.id); assert.equal(m.goals[0].own, false); pass(m, 9, () => m.phase === 'ready'); assert.equal(m.restart.team.id, 1, 'the others kick off after your goal');
  }
  for (let i = 0; i < 10; i++) {
    const m = begin({ you: 'LCM', rnd: seeded(760 + i) }), p = m.you, d = p.team.dir, line = M.target(p.team), q = m.teams[0].players[9]; clearPitch(m, [p, q]); put(m.teams[1].players[0], 20, line - d * 30); put(p, -8, line - d * 18); put(q, 2, line - d * 10); giveBall(m, p); m.steer(0.7, d * 0.6, false); pass(m, 0.05); m.press('pass'); pass(m, 5, () => m.phase !== 'play'); if (m.phase === 'goal' && m.scorer === q) { helped++; assert.equal(m.yours.assists, 1); assert.equal(m.goals[0].helper.id, p.id); }
  }
  assert.ok(scored >= 8, `${scored} of 10 went in`); assert.ok(helped >= 5, `${helped} of 10 passes became a goal`);
});

test('a tackle in the right place usually wins the ball', () => {
  let won = 0; const n = 20;
  for (let i = 0; i < n; i++) { const m = begin({ you: 'DM', rnd: seeded(900 + i) }), p = m.you, q = m.teams[1].players[9]; clearPitch(m, [p, q]); put(q, 0, 50); put(p, 0.2, 50 + q.team.dir * 1.8); giveBall(m, q); assert.equal(m.press('tackle'), 'tackle'); pass(m, 0.7, () => m.owner !== q); if (m.owner !== q) won++; }
  assert.ok(won >= n * 0.55, `${won} of ${n}`);
});

test('the ball over the line gives a throw-in, a corner or a goal kick', () => {
  const out = (x, z, last) => { const m = begin({ rnd: seeded(5) }); m.owner = null; m.pass = m.shot = null; m.last = m.teams[last].players[5]; Object.assign(m.ball, { x, y: PS.BALL.r, z, vx: 0, vy: 0, vz: 0, asleep: false }); pass(m, 0.2, () => m.phase === 'dead'); return m; };
  const side = out(HALF + 0.4, 40, 0); assert.equal(side.restart.type, 'throw-in'); assert.equal(side.restart.team.id, 1);
  const home = side.teams[0], line = M.goalOf(home), over = line + (line ? 0.4 : -0.4); const corner = out(12, over, 0); assert.equal(corner.restart.type, 'corner'); assert.equal(corner.restart.team.id, 1);
  const kick = out(12, over, 1); assert.equal(kick.restart.type, 'goal kick'); assert.equal(kick.restart.team.id, 0);
  for (const m of [side, corner, kick]) { const { type, team } = m.restart; pass(m, 12, () => m.phase === 'play'); assert.equal(m.phase, 'play'); assert.equal(m.last.team.id, team.id, 'the right team takes it'); pass(m, 0.4); assert.equal(m.phase, 'play', `the ball went straight out again from the ${type}`); }
});

test('in goal, time slows down for a shot at you, and diving to the ball saves most of them', () => {
  const shots = (level, dives) => {
    let saved = 0, all = 0, slowest = 1;
    for (let i = 0; i < 24; i++) {
      const rnd = seeded(1200 + i), m = begin({ you: 'GK', level, rnd: seeded(1100 + i) }), p = m.you, d = p.team.dir, line = M.goalOf(p.team), q = m.teams[1].players[9]; clearPitch(m, [p, q]); put(p, 0, line + d * 0.8); put(q, 6 - rnd() * 12, line + d * 13); p.face = null; p.yaw = d > 0 ? 0 : Math.PI; giveBall(m, q);
      m.shootAt(q, (rnd() < 0.5 ? -1 : 1) * (0.55 + 0.4 * rnd()), 0.3 + rnd() * 1.5, 0.7); let wait = -1, asked = false, t = 0, end = '';
      while (t < 6 && !end) { t += FRAME; const rate = m.tempo(FRAME), c = m.danger(p.team); slowest = Math.min(slowest, rate); if (c && c.on && !asked) { asked = true; all++; wait = 0.35; } if (wait > 0 && (wait -= FRAME) <= 0 && dives) { const a = m.meeting(p); if (a) m.dive(p, a.x, a.y, rate, a.t); } for (const e of m.update(FRAME * rate)) if (e.type === 'goal' && e.team) end = 'goal'; else if (e.type === 'save' || e.type === 'catch') end = 'saved'; if (m.phase !== 'play') break; }
      if (asked && end !== 'goal') saved++;
    }
    return { saved: saved / all, all, slowest };
  };
  const still = shots('medium', false), easy = shots('easy', true), medium = shots('medium', true); assert.ok(medium.all > 12); assert.ok(medium.slowest < 0.9 && medium.slowest >= PS.MATCH.slowest); assert.ok(easy.slowest < medium.slowest);
  assert.ok(medium.saved > 0.55, `saved ${medium.saved.toFixed(2)}`); assert.ok(easy.saved >= medium.saved - 0.1); assert.ok(still.saved < 0.45, `standing still saved ${still.saved.toFixed(2)}`);
});

test('the ball is safe in the hands of the goalkeeper, and is kicked away in the end', () => {
  const holding = () => { const m = begin({ you: 'GK', rnd: seeded(11) }), p = m.you; clearPitch(m, [p, m.teams[1].players[9]]); put(p, 0, M.goalOf(p.team) + p.team.dir * 4); put(m.teams[1].players[9], 1, p.z + p.team.dir * 1.5); m.owner = null; m.hold(p); return m; };
  const wait = holding(); pass(wait, PS.MATCH.keep - 1, () => !wait.you.holding); assert.ok(wait.owner === wait.you); pass(wait, 4, () => !wait.you.holding); assert.ok(!wait.you.holding, 'held on to it for ever');
  for (const button of ['pass', 'shoot']) { const m = holding(); pass(m, 0.5); assert.ok(m.press(button, 1)); pass(m, 1.5, () => !m.you.holding); assert.ok(!m.you.holding && m.last === m.you); assert.equal(m.yours.passes, 1); }
});

test('calling for the ball makes your team look for you', () => {
  const passes = call => { let got = 0; for (let i = 0; i < 14; i++) { const m = begin({ you: 'RW', rnd: seeded(1500 + i) }), p = m.you, q = m.teams[0].players[6]; clearPitch(m, [p, q, m.teams[0].players[1]]); const d = p.team.dir; put(q, 0, LEN / 2 + d * 5); put(p, -d * 14, LEN / 2 + d * 4); put(m.teams[0].players[1], -d * 6, LEN / 2 - d * 4); giveBall(m, q); if (call) m.press('pass'); pass(m, 1.6, () => m.owner === p); if (m.owner === p || (m.pass && m.pass.to === p)) got++; } return got; };
  const called = passes(true); assert.ok(called >= 11, `${called} of 14`);
});
