// Whole matches played by the computer, from the first whistle to the last.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { PS, seeded, newMatch, FRAME } = require('./play.js'), LEN = PS.PITCH.length, HALF = PS.PITCH.halfWidth;
const finite = m => [m.ball.x, m.ball.y, m.ball.z, m.ball.vx, m.ball.vy, m.ball.vz, ...m.players.flatMap(p => [p.x, p.z, p.vx, p.vz, p.yaw])].every(Number.isFinite);

for (const level of ['easy', 'medium', 'hard']) test(`the computer plays whole matches on ${level}`, () => {
  let goals = 0, shots = 0, passes = 0; const n = 3;
  for (let g = 0; g < n; g++) {
    const m = newMatch({ level, rnd: seeded(40 + g) }), first = m.teams.map(T => T.dir), opened = m.restart.team; let t = 0, dead = 0, ends = null, second = null;
    while (m.phase !== 'full') {
      m.update(FRAME); t += FRAME; dead = m.phase === 'dead' ? dead + FRAME : 0;
      assert.ok(finite(m), `a number got lost after ${t.toFixed(1)} s`); assert.ok(dead < 12, `${m.restart.type} was never taken`); assert.ok(t < 600, 'the match never ended');
      for (const p of m.players) assert.ok(Math.abs(p.x) < HALF + 5 && p.z > -5 && p.z < LEN + 5, 'a player left the stadium');
      if (m.half === 2 && !ends) { ends = m.teams.map(T => T.dir); second = m.restart.team; }
    }
    assert.deepEqual(ends, first.map(d => -d), 'the teams change ends'); assert.notEqual(second.id, opened.id, 'the other team kicks off the second half'); assert.equal(m.minute, 90);
    for (const T of m.teams) { assert.equal(T.score, m.goals.filter(x => x.team === T).length); assert.ok(T.stats.onTarget <= T.stats.shots); shots += T.stats.shots; passes += T.stats.completed; goals += T.score; }
  }
  assert.ok(goals / n >= 0.3 && goals / n <= 9, `${goals} goals in ${n} matches`); assert.ok(shots / n > 3, `${shots} shots in ${n} matches`); assert.ok(passes / n > 40, `${passes} passes in ${n} matches`);
});
