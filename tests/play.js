// Plays whole shots without a screen, with the same code as the game: real run of the clock at
// 60 pictures a second, a real goalkeeper made of bones, and real contact with the ball.
const { PS, THREE, seeded } = require('./load.js');

// Just the skeleton; the skin is only needed for drawing.
function skeleton() {
  const bones = PS.body.BONES.map(() => new THREE.Bone()), group = new THREE.Group(); group.add(new THREE.Group());
  return { bones, group };
}
const newKeeper = () => new PS.moves.Keeper(new PS.rig.Rig(skeleton()));

const FRAME = 1 / 60;

// You in goal. decide(shot) -> null to stand still, or { at: seconds after the kick, right, y }.
function faceShot(o) {
  const { level, distance, rnd, decide } = o, L = PS.LEVELS[level], keeper = o.keeper || newKeeper(); keeper.reset();
  const duel = new PS.duel.Duel(keeper); duel.rnd = rnd; duel.place(distance);
  const plan = o.plan || PS.ai.planShot(level, distance, rnd, []), kick = duel.kick(plan.x, plan.y, plan.speed, plan.spin), rate = PS.duel.clockRate(level, distance, kick.v.time);
  const total = kick.meeting ? kick.meeting.t / rate : 1, choice = decide ? decide({ plan, kick, seconds: total }) : null, look = new THREE.Vector3();
  let t = 0; for (let i = 0; i < 20; i++) keeper.update(FRAME, look.set(0, 0.1, distance));
  duel.strike(kick);
  while (!duel.result && t < 8) {
    t += FRAME; const left = (kick.meeting ? kick.meeting.t - duel.time : 0) / rate;
    if (choice && keeper.state === 'ready' && t >= choice.at) duel.send(-choice.right, choice.y, 1, left);
    const m = kick.meeting;
    if (m && keeper.state === 'ready' && Math.abs(m.x) <= 0.62 && m.y <= 2.45 && left <= PS.moves.diveTime(Math.abs(m.x), m.y) * 1.05) duel.send(m.x, m.y, 1, left);
    duel.help(L.hands);
    keeper.update(FRAME, look.set(duel.at.x, duel.at.y, duel.at.z - 0.35)); duel.update(FRAME, rate, L.reach);
  }
  return { result: duel.result || 'none', plan, seconds: total, duel, keeper, rate };
}

// You as the taker, against the AI goalkeeper.
function takeShot(o) {
  const { level, distance, rnd } = o, L = PS.LEVELS[level], keeper = o.keeper || newKeeper(); keeper.reset();
  const duel = new PS.duel.Duel(keeper); duel.rnd = rnd; duel.place(distance);
  const spread = PS.aim.kickSpread(o.power, distance), kick = duel.kick(o.x + PS.ai.bell(rnd, spread), Math.max(0.13, o.y + PS.ai.bell(rnd, spread * 0.7)), PS.aim.kickSpeed(o.power, distance), PS.aim.kickSpin(o.bend || 0, o.power));
  const plan = duel.guard(level, kick, rnd), look = new THREE.Vector3(); let t = -0.4;
  while (!duel.result && t < 8) {
    const before = t; t += FRAME; if (before < 0 && t >= 0) duel.strike(kick);
    duel.react(t); if (t > 0) duel.help(L.aiHands);
    keeper.update(FRAME, look.set(duel.at.x, duel.at.y, duel.at.z - 0.35)); duel.update(before < 0 && t >= 0 ? t : FRAME, 1, L.aiReach);
  }
  return { result: duel.result || 'none', plan, kick, duel, keeper };
}

// Eleven against eleven. Only the goalkeepers need a body, because the ball bounces off them.
const newMatch = o => new PS.match.Match(Object.assign({ level: 'medium' }, o, { runner: p => p.keeper ? new PS.runner.Runner(new PS.rig.Rig(skeleton()), true) : null }));

module.exports = { PS, THREE, seeded, newKeeper, faceShot, takeShot, newMatch, FRAME };
