// A match: eleven against eleven, the ball, the rules and the clock. The computer's players are in tactics.js.
// No drawing in here, so whole matches can be played out in the tests.
(function (root) {
  const PS = root.PS = root.PS || {}, P = PS.physics, R = PS.BALL.r, GOAL = PS.GOAL, LEN = PS.PITCH.length, HALF = PS.PITCH.halfWidth, K = PS.MATCH, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, hyp = Math.hypot;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const angle = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  // ---------------------------------------------------------------- Where things are for a team
  // up: 0 on their own goal line, 1 on the other. across: -1 on their left touchline, 1 on the right one.
  const up = (T, z) => (T.dir > 0 ? z : LEN - z) / LEN, across = (T, x) => -T.dir * x / HALF;
  const toX = (T, w) => -T.dir * w * HALF, toZ = (T, u) => T.dir > 0 ? u * LEN : LEN - u * LEN;
  const goalOf = T => T.dir > 0 ? 0 : LEN, target = T => T.dir > 0 ? LEN : 0;
  const inBox = (T, x, z) => up(T, z) < 16.5 / LEN && Math.abs(x) < 20.16;       // their own penalty area

  // ---------------------------------------------------------------- The ball
  // The physics only knows the goal at z = 0. For the other one the ball is turned half a circle around the centre spot.
  function flip(b) { b.x = -b.x; b.z = LEN - b.z; b.vx = -b.vx; b.vz = -b.vz; b.sx = -b.sx; b.sz = -b.sz; return b; }
  function roll(b, h, events) { const far = b.z > LEN / 2; if (far) flip(b); P.step(b, h, events); if (far) flip(b); }
  const COPY = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'sx', 'sy', 'sz', 'inside', 'goal', 'asleep', 'netted', 'grass'];
  const copy = (to, from) => { for (const k of COPY) to[k] = from[k]; return to; };

  // A kick from the ball to x, y, z through the air, at a given speed. bend: spin to the side.
  function through(b, x, y, z, speed, bend) {
    const dx = x - b.x, dz = z - b.z, d = Math.max(0.5, hyp(dx, dz)), ux = dx / d, uz = dz / d;
    const v = P.solve({ x: 0, y: b.y, z: d }, { x: 0, y, z: 0 }, speed, { x: 0, y: bend || 0, z: 0 }); if (!v) return null;
    return { vx: -uz * v.vx - ux * v.vz, vy: v.vy, vz: ux * v.vx - uz * v.vz, sy: bend || 0, time: v.time };
  }
  // A pass along the ground that still rolls at "arrive" metres per second when it gets there.
  function along(d, arrive) {
    let v2 = arrive * arrive, time = 0;
    for (let s = 0; s < d; s += 0.5) { const v = Math.sqrt(v2), slow = (2.1 + 0.32 * v) * K.grass + 0.0112 * v2; v2 += slow; time += 0.5 / v; }
    return { speed: Math.sqrt(v2), time };
  }
  // A lob by hand or with the head: the speed over the ground decides how high it goes.
  function lob(b, x, y, z, speed) { const dx = x - b.x, dz = z - b.z, d = Math.max(0.3, hyp(dx, dz)), t = d / speed; return { vx: dx / t, vy: (y - b.y) / t + P.G * t / 2, vz: dz / t, sy: 0, time: t }; }

  const AHEAD = 66, EVERY = 0.05;                      // how far players see the ball coming: so many moments, this many seconds apart
  const BUSY = { slide: 1, dive: 1, rise: 1, throw: 1, trip: 1, joy: 1, sad: 1, head: 1, roll: 1 };
  const TEAM_STATS = () => ({ shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, corners: 0, saves: 0, ball: 0 });
  const YOUR_STATS = () => ({ goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, saves: 0, conceded: 0 });

  class Match {
    // you: the position you play (an id from PS.FORMATION), or nothing to watch. runner: makes the body of a player.
    constructor(o) {
      this.level = o.level || 'medium'; this.rnd = o.rnd || Math.random; this.events = []; this.players = []; this.yours = YOUR_STATS();
      this.ball = P.newBall(0, R, LEN / 2); this.ball.grass = K.grass; this.at = { x: 0, y: R, z: LEN / 2 }; this.old = { x: 0, y: R, z: LEN / 2 };
      this.path = new Float32Array(AHEAD * 3); this.ghost = P.newBall(0, R, 0); this.near = P.newBall(0, R, 0);
      this.teams = [0, 1].map(id => ({ id, dir: id ? 1 : -1, score: 0, L: K.levels[id || (o.you === 'GK' && this.level === 'hard') ? this.level : 'medium'], stats: TEAM_STATS(), players: [], tick: 0, first: null, second: null }));
      for (const T of this.teams) for (const [slot, f] of PS.FORMATION.entries()) {
        const p = {
          id: this.players.length, team: T, slot, role: f, keeper: slot === 0, you: T.id === 0 && f.id === o.you, x: 0, z: 0, vx: 0, vz: 0, goX: 0, goZ: 0, yaw: 0, face: null, beat: this.rnd(),
          act: null, stun: 0, cool: 0, alert: false, holding: false, energy: 1, pace: (slot === 0 ? 0.92 : f.line > 0.5 ? 1.03 : f.line < -0.6 ? 0.98 : 1) * (T.id ? T.L.pace : 1), left: f.wide < -0.2, think: this.rnd() * 0.3, meet: { t: 9, x: 0, z: 0, y: 0 }, high: { t: 9, x: 0, z: 0, y: 0 }
        };
        p.runner = o.runner ? o.runner(p) : null; if (p.keeper && p.runner) { const r = p.runner; p.duel = new PS.duel.Duel(r.diver); p.duel.rnd = r.diver.rnd = this.rnd; r.phase = this.rnd(); r.clock = this.rnd() * 9; r.diver.reset(); }
        T.players.push(p); this.players.push(p); if (p.you) this.you = p;
      }
      this.stick = { x: 0, z: 0, sprint: false, idle: 9 };
      this.half = 1; this.clock = 0; this.time = 0; this.kicks = 0; this.owner = null; this.last = null; this.side = null; this.pass = null; this.shot = null; this.goals = [];
      this.rate = 1; this.opened = this.rnd() < 0.5 ? 0 : 1; this.kickoff(this.teams[this.opened]);
    }
    say(type, more) { this.events.push(Object.assign({ type }, more)); }
    foe(T) { return this.teams[1 - T.id]; }
    // The minute on the scoreboard, 0 to 90.
    get minute() { return Math.min(45 * this.half, (this.half - 1) * 45 + this.clock / K.half * 45); }

    // ---------------------------------------------------------------- Starting and stopping play
    enter(phase, seconds) { this.phase = phase; this.since = 0; this.cutAt = seconds === undefined ? Infinity : this.time + seconds; }
    still(p) { p.vx = p.vz = p.goX = p.goZ = 0; p.act = null; p.stun = p.cool = 0; p.face = null; p.holding = false; p.run = 0; if (p.duel) { p.duel.held = false; p.runner.diver.reset(); } }
    put(p, u, w) { const T = p.team; this.still(p); p.x = toX(T, w); p.z = toZ(T, u); p.yaw = T.dir > 0 ? 0 : Math.PI; }

    // Everyone in their own half, and the ball on the centre spot.
    kickoff(T) {
      for (const Q of this.teams) for (const p of Q.players) this.put(p, p.role.start, p.role.wide * 0.92);
      const taker = T.players.find(p => p.role.id === 'ST'), mate = T.players.find(p => p.role.id === 'LCM'); this.put(taker, 0.4945, 0); this.put(mate, 0.455, -0.16);
      this.release(); Object.assign(this.ball, P.newBall(0, R, LEN / 2), { grass: K.grass }); this.settle(); this.last = taker; this.side = T; this.restart = { type: 'kick-off', team: T, taker };
      this.enter('ready'); this.say('ready', { team: T });
    }
    release() { this.owner = null; this.pass = null; this.shot = null; this.want = null; }
    settle() { const b = this.ball; for (const k of ['x', 'y', 'z']) this.old[k] = this.at[k] = b[k]; this.kicks++; this.spare = 0; }

    // The ball has left the pitch, or the goalkeeper kicks it back into play.
    stop(type, T, x, z) {
      const free = T.players.filter(p => !p.keeper && !p.you); let taker = null;
      if (type === 'goal kick') taker = T.players[0];
      else if (type === 'corner') taker = T.players.find(p => p.role.id === (across(T, x) > 0 ? 'RW' : 'LW') && !p.you) || T.players.find(p => p.role.id === (across(T, x) > 0 ? 'RB' : 'LB'));
      else taker = free.reduce((a, p) => hyp(p.x - x, p.z - z) < hyp(a.x - x, a.z - z) ? p : a);
      this.release(); this.restart = { type, team: T, x, z, taker, set: false }; this.side = T;
      if (type === 'corner') T.stats.corners++;
      this.enter('dead', type === 'corner' ? 1.3 : undefined); this.say('out', { what: type, team: T });
    }
    setCorner() {
      const { team: T, x, z, taker } = this.restart, F = this.foe(T), s = Math.sign(across(T, x)), b = this.ball;
      const RUN = { ST: [0.905, 0.02], RCB: [0.885, s * 0.10], LCB: [0.895, -s * 0.12], RW: [0.93, -s * 0.16], LW: [0.93, -s * 0.16], RCM: [0.875, -s * 0.02], LCM: [0.83, s * 0.16], DM: [0.80, -s * 0.10], RB: [0.56, 0.24], LB: [0.56, -0.24] };
      for (const p of T.players) { if (p === taker) continue; const q = RUN[p.role.id]; if (q) this.put(p, q[0], q[1]); else this.put(p, 0.14, 0); }
      this.put(taker, 1 + 0.12 / LEN, Math.sign(across(T, x)) * (1 + 0.2 / HALF)); taker.yaw = Math.atan2(-taker.x, target(T) - T.dir * 9 - taker.z);
      const GUARD = { GK: [0.008, 0], RCB: [0.075, 0.06], LCB: [0.075, -0.08], RB: [0.05, 0.13], LB: [0.05, -0.13], DM: [0.10, 0.01], RCM: [0.125, 0.10], LCM: [0.125, -0.10], RW: [0.19, 0.26], LW: [0.19, -0.26], ST: [0.42, 0] };
      for (const p of F.players) { const q = GUARD[p.role.id]; this.put(p, q[0], q[1]); if (!p.keeper) p.yaw = Math.atan2(x - p.x, z - p.z); }
      Object.assign(b, P.newBall(x, R, z), { grass: K.grass }); this.settle(); this.restart.set = true; this.cutAt = Infinity; this.since = 0; this.say('cut');
    }
    score(T) {
      const s = this.shot, by = s && s.by.team === T ? s.by : this.last && this.last.team === T ? this.last : null, helper = by && this.fed && this.fed.to === by && this.fed.team === T && this.time - this.fed.at < 9 ? this.fed.by : null;
      T.score++; const goal = { team: T, by, helper: helper === by ? null : helper, minute: Math.max(1, Math.ceil(this.minute)), own: !by }; this.goals.push(goal);
      if (by && s && !s.on) { s.on = true; T.stats.onTarget++; if (by.you) this.yours.onTarget++; }
      if (by && by.you) this.yours.goals++; if (goal.helper && goal.helper.you) this.yours.assists++; if (this.you && this.you.keeper && T.id === 1) this.yours.conceded++;
      this.scorer = by || T.players.find(p => p.role.id === 'ST'); this.release(); this.side = T;
      for (const p of this.players) { if (p.act && (p.act.type === 'dive' || p.act.type === 'rise')) continue; p.act = null; }
      this.corner = { x: Math.sign(this.scorer.x || 1) * (HALF - 5), z: target(T) - T.dir * 6 };
      this.enter('goal', 6.2); this.say('goal', goal);
    }
    // Skip what is left of a celebration.
    skip() { if (this.phase === 'goal' || this.phase === 'half') this.cutAt = Math.min(this.cutAt, this.time + 0.4); }

    clockwork(dt) {
      const r = this.restart;
      if (this.phase === 'play' || this.phase === 'dead') {
        this.clock += dt; if (this.owner) this.owner.team.stats.ball += dt;
        // The half ends when the time is up, but never in the middle of an attack on goal.
        const near = Math.min(this.ball.z, LEN - this.ball.z) < 28 && this.phase === 'play' || this.shot || r && r.type === 'corner' && this.phase === 'dead';
        if (this.clock > K.half && (!near || this.clock > K.half + 9)) { this.say('whistle', { long: true }); this.release(); if (this.half === 1) { this.enter('half', 3.6); this.say('half'); } else { this.enter('full'); this.say('full'); } return; }
      }
      if (this.phase === 'ready' && this.since > (this.intro || 1.5)) { this.intro = 0; this.enter('play'); this.take(r.taker); r.taker.think = 0.35; this.say('whistle'); }
      if (this.time < this.cutAt) return;
      if (this.phase === 'goal') { this.say('cut'); this.kickoff(this.foe(this.goals[this.goals.length - 1].team)); }
      else if (this.phase === 'half') { this.half = 2; this.clock = 0; for (const T of this.teams) T.dir = -T.dir; this.say('cut'); this.kickoff(this.teams[1 - this.opened]); }
      else if (this.phase === 'dead') this.setCorner();
    }

    // ---------------------------------------------------------------- Seeing the ball coming
    // Where the ball will be in the next three seconds, and when each player could get to it.
    foresee(dt) {
      this.seen = (this.seen || 0) - dt; if (this.owner || (this.seen > 0 && this.seenKick === this.kicks)) return;
      this.seen = 0.1; this.seenKick = this.kicks; const g = copy(this.ghost, this.ball), path = this.path; g.asleep = false;
      for (let i = 0; i < AHEAD; i++) { path[i * 3] = g.x; path[i * 3 + 1] = g.y; path[i * 3 + 2] = g.z; for (let s = 0; s < 6; s++) roll(g, EVERY / 6, null); }
      for (const p of this.players) this.reach(p);
    }
    reach(p) {
      const path = this.path, top = K.sprint * p.pace * 0.93, wait = p.act && BUSY[p.act.type] ? 0.6 : p.stun; p.meet.t = p.high.t = 9;
      for (let i = 0; i < AHEAD; i++) {
        const y = path[i * 3 + 1], t = i * EVERY, foot = y < 1.05; if (y > 2.3 || (!foot && (p.high.t < 9 || y < 1.35))) continue;
        const x = path[i * 3], z = path[i * 3 + 2], d = hyp(x - p.x - p.vx * 0.15, z - p.z - p.vz * 0.15) - 0.7;
        if (d > top * Math.max(0, t - 0.08 - wait)) continue;
        const m = foot ? p.meet : p.high; m.t = t; m.x = x; m.y = y; m.z = z; if (foot) return;
      }
      const i = AHEAD - 1, m = p.meet; m.x = path[i * 3]; m.y = path[i * 3 + 1]; m.z = path[i * 3 + 2]; m.t = AHEAD * EVERY + hyp(m.x - p.x, m.z - p.z) / top;
    }

    // ---------------------------------------------------------------- Moving
    // Walk or run to a place, slowing down on arrival. face: an angle to look at while going there.
    go(p, x, z, speed, face) {
      const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); p.face = face === undefined ? null : face; if (d < 0.12) { p.goX = p.goZ = 0; return d; }
      const v = Math.min(speed * p.pace, d * 2.6); p.goX = dx / d * v; p.goZ = dz / d * v; return d;
    }
    move(p, dt) {
      p.stun = Math.max(0, p.stun - dt); p.cool = Math.max(0, p.cool - dt); const a = p.act, b = this.ball;
      if (a) { a.t += dt; if (a.type === 'dive' || a.type === 'rise') { p.vx = p.vz = 0; return; } }
      let gx = p.goX, gz = p.goZ, grip = K.grip * (p.you ? 1.45 : 1);
      if (a) {
        if (a.type === 'kick') { const k = a.t < 0.22 ? 0.55 : 0.85; gx *= k; gz *= k; }
        else if (a.type === 'slide') { const v = a.t < a.down ? lerp(8.4, 1.2, a.t / a.down) : 0; p.vx = a.x * v; p.vz = a.z * v; gx = p.vx; gz = p.vz; }
        else if (a.type === 'trip') { gx *= 0.35; gz *= 0.35; } else if (a.type === 'head') { gx = p.vx; gz = p.vz; } else if (a.type === 'poke') { gx *= 0.8; gz *= 0.8; }
        else if (a.type === 'throw' || a.type === 'roll') gx = gz = 0;
      }
      if (this.owner === p) grip *= 0.86;
      const dx = gx - p.vx, dz = gz - p.vz, l = hyp(dx, dz), k = l > grip * dt ? grip * dt / l : 1; p.vx += dx * k; p.vz += dz * k; p.x += p.vx * dt; p.z += p.vz * dt;
      const edge = this.phase === 'goal' ? 4.4 : 1.6; p.x = clamp(p.x, -HALF - edge, HALF + edge); p.z = clamp(p.z, -edge, LEN + edge);
      if (Math.abs(p.x) < GOAL.half + 0.3 && this.phase !== 'goal') p.z = clamp(p.z, -0.1, LEN + 0.1);
      const v = hyp(p.vx, p.vz); p.beat += dt / PS.runner.gait(Math.max(0.6, v))[1] * Math.min(1, v / 0.6); p.beat -= Math.floor(p.beat);
      const want = a && a.yaw !== undefined ? a.yaw : p.face !== null ? p.face : v > 0.9 ? Math.atan2(p.vx, p.vz) : Math.atan2(b.x - p.x, b.z - p.z);
      const rate = (a && a.yaw !== undefined ? 15 : p.you ? 12 : 9) * dt; p.yaw += clamp(angle(p.yaw, want), -rate, rate);
    }
    // Players do not run through each other.
    apart() {
      const list = this.players;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > 0.62 || Math.abs(dz) > 0.62) continue;
        const d = hyp(dx, dz) || 0.01; if (d >= 0.62) continue;
        const fa = a.act && (a.act.type === 'dive' || a.act.type === 'rise') ? 0 : 1, fb = b.act && (b.act.type === 'dive' || b.act.type === 'rise') ? 0 : 1, push = (0.62 - d) / d / Math.max(1, fa + fb) * 0.5;
        a.x -= dx * push * fa; a.z -= dz * push * fa; b.x += dx * push * fb; b.z += dz * push * fb;
      }
    }

    // ---------------------------------------------------------------- On the ball
    // p has the ball under control from now on.
    take(p) {
      const pass = this.pass; if (this.owner === p) return;
      if (pass && pass.by !== p) { if (pass.by.team === p.team) { p.team.stats.completed++; if (pass.by.you) this.yours.completed++; this.fed = { by: pass.by, to: p, team: p.team, at: this.time }; } else this.fed = null; }
      if (this.last && this.last.team !== p.team) this.fed = null;
      this.owner = p; this.last = p; this.side = p.team; this.pass = null; this.shot = null; this.kicks++; p.think = Math.min(p.think, 0.12 + this.rnd() * 0.12); p.run = 0; p.since = this.time;
      for (const q of this.foe(p.team).players) q.cool = Math.max(q.cool, 0.45);
      const w = this.want; if (w && p.you && this.time < w.until) { this.want = null; if (w.type === 'shoot') this.shootYours(w.power, 0.07); else this.passYours(0.07); }
    }
    // Send the ball on its way. v: {vx, vy, vz, sy}.
    strike(p, v, event) {
      const b = this.ball; this.owner = null; Object.assign(b, { vx: v.vx, vy: v.vy, vz: v.vz, sx: 0, sy: v.sy || 0, sz: 0, asleep: false, netted: false }); this.last = p; p.stun = 0.35; this.settle(); this.blocked = null;
      if (this.phase === 'dead') this.enter('play');
      for (const T of this.teams) { const k = T.players[0]; if (k.duel && !(k.act && k.act.type === 'dive')) k.duel.result = ''; }
      this.say(event || 'kick', { power: clamp((hyp(v.vx, v.vy, v.vz) - 6) / 24, 0, 1), by: p });
    }
    // The leg swings first and the ball leaves a moment later. go() makes the kick when that moment comes.
    kick(p, power, yaw, go, windup) { if (p.act && BUSY[p.act.type]) return false; p.act = { type: 'kick', t: -(windup || K.windup), power, yaw, go, left: p.left, done: false }; return true; }

    // Pass to a team mate, along the ground or through the air, a little ahead of where they are running.
    passTo(p, q, high, windup) {
      const b = this.ball, L = p.team.L, off = p.you ? 0.35 : L.pass, near = this.pressure(p);
      const yaw = Math.atan2(q.x + q.vx * 0.5 - p.x, q.z + q.vz * 0.5 - p.z);
      return this.kick(p, high ? 0.55 : 0.25, yaw, () => {
        let x = q.x, z = q.z, d = hyp(x - b.x, z - b.z), time = 0, v = null;
        for (let i = 0; i < 3; i++) { time = high ? 0.35 + d / 17 : along(d, clamp(5.5 + d * 0.12, 6, 9)).time; const lead = Math.min(time, 1.5) * 0.92; x = clamp(q.x + q.vx * lead, -HALF + 0.6, HALF - 0.6); z = clamp(q.z + q.vz * lead, 0.8, LEN - 0.8); d = hyp(x - b.x, z - b.z); }
        const miss = PS.ai.bell(this.rnd, (0.018 + near * 0.022) * off) + 0; const s = Math.sin(miss), c = Math.cos(miss), dx = x - b.x, dz = z - b.z; x = b.x + dx * c + dz * s; z = b.z + dz * c - dx * s;
        if (high) v = through(b, x, 0.4, z, P.slowest(d) * 1.03 * (1 + PS.ai.bell(this.rnd, 0.03 * off)), 0);
        if (!v) { const a = along(d, clamp(5.5 + d * 0.12, 6, 9)), sp = Math.min(27, a.speed * (1 + PS.ai.bell(this.rnd, 0.04 * off))); v = { vx: dx / d * sp, vy: 0, vz: dz / d * sp, time: a.time }; const nx = x - b.x, nz = z - b.z, l = hyp(nx, nz) || 1; v.vx = nx / l * sp; v.vz = nz / l * sp; }
        p.team.stats.passes++; if (p.you) this.yours.passes++; this.strike(p, v); this.pass = { by: p, to: q, x, z, at: this.time, high }; this.side = p.team;
      }, windup);
    }
    // Hit it at the goal. right: -1 to 1 across the goal as the shooter sees it, y: height, power: 0 to 1.
    shootAt(p, right, y, power, windup, spread) {
      const T = p.team, b = this.ball, gz = target(T), x = -T.dir * right * (GOAL.half - 0.42), d = hyp(x - b.x, gz - b.z), off = (p.you ? spread : (0.62 + this.pressure(p) * 0.42) * T.L.shot) * Math.pow(d / 14, 0.8);
      return this.kick(p, 0.6 + 0.4 * power, Math.atan2(x - p.x, gz - p.z), () => {
        const gx = x + PS.ai.bell(this.rnd, off), gy = Math.max(R + 0.02, y + PS.ai.bell(this.rnd, off * 0.55)), v = through(b, gx, gy, gz, lerp(17, 30, power), (this.rnd() - 0.5) * 50); if (!v) return;
        T.stats.shots++; if (p.you) this.yours.shots++; this.strike(p, v); this.shot = { by: p, at: this.time, on: false }; this.side = T;
      }, windup);
    }
    // Just get it away: forward, high and towards the side.
    clear(p, windup) {
      const T = p.team, b = this.ball, x = clamp(p.x + (this.rnd() - 0.5) * 26 + Math.sign(p.x || 1) * 8, -HALF + 4, HALF - 4), z = clamp(p.z + T.dir * (38 + this.rnd() * 14), 12, LEN - 12);
      return this.kick(p, 0.8, Math.atan2(x - p.x, z - p.z), () => { const v = through(b, x, 0.4, z, P.slowest(hyp(x - b.x, z - b.z)) * 1.02, 0); if (v) { this.strike(p, v); this.pass = null; } }, windup);
    }
    // How closely the nearest opponent is breathing down their neck, 0 to 1.
    pressure(p) { let d = 9; for (const q of this.foe(p.team).players) d = Math.min(d, hyp(q.x - p.x, q.z - p.z)); return clamp((3.2 - d) / 2.4, 0, 1); }

    // The ball stays close to the feet of the player who has it, a little further away with every long step.
    dribble(p, dt) {
      const b = this.ball, v = hyp(p.vx, p.vz), sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), a = p.act, s = p.left ? 1 : -1;
      let ahead = 0.40 + v * 0.052 + 0.5 * (1 + Math.cos(p.beat * TAU)) * v * 0.034, side = s * 0.09; if (a && a.type === 'kick' && !a.done) { const k = smooth(-0.16, 0, a.t); ahead = lerp(ahead, 0.24, k); side = lerp(side, s * 0.16, k); }
      const tx = p.x + sin * ahead + cos * side, tz = p.z + cos * ahead - sin * side, k = 1 - Math.exp(-dt * (17 + v)), ox = b.x, oz = b.z;
      b.x = lerp(b.x, tx, k); b.z = lerp(b.z, tz, k); b.y += (R - b.y) * Math.min(1, dt * 12); if (dt > 0) { b.vx = (b.x - ox) / dt; b.vz = (b.z - oz) / dt; b.vy = 0; }
      b.sx = b.vz / R; b.sz = -b.vx / R; b.sy = 0; b.asleep = false;
    }

    // ---------------------------------------------------------------- Winning it back
    // A foot stuck out for the ball of the player who has it.
    poke(p) {
      const o = this.owner; if (!o || o.team === p.team || o.holding || p.cool > 0 || p.stun > 0 || p.act) return false;
      const b = this.ball, L = p.you ? { tackle: 0.52 } : p.team.L, sin = Math.sin(o.yaw), cos = Math.cos(o.yaw), front = ((p.x - o.x) * sin + (p.z - o.z) * cos) / Math.max(0.3, hyp(p.x - o.x, p.z - o.z));
      p.act = { type: 'poke', t: 0, left: (b.x - p.x) * Math.cos(p.yaw) - (b.z - p.z) * Math.sin(p.yaw) > 0, yaw: Math.atan2(b.x - p.x, b.z - p.z) }; p.cool = 0.85 + this.rnd() * 0.5;
      const luck = L.tackle + 0.13 * front - (o.act && o.act.type === 'kick' ? 0.12 : 0) - (o.you && this.level === 'easy' ? 0.05 : 0); if (this.rnd() > luck) { p.stun = 0.4; return false; }
      this.win(p, o); return true;
    }
    win(p, o) {
      const b = this.ball; p.team.stats.tackles++; if (p.you) this.yours.tackles++; this.say('tackle', { by: p }); this.fed = null;
      o.act = { type: 'trip', t: 0 }; o.stun = 0.75; this.last = p;
      if (this.rnd() < 0.62) { this.owner = null; this.take(p); return; }
      const a = p.yaw + (this.rnd() - 0.5) * 1.4, v = 3.5 + this.rnd() * 3.5; this.owner = null; Object.assign(b, { vx: Math.sin(a) * v + p.vx * 0.3, vy: 0.4, vz: Math.cos(a) * v + p.vz * 0.3, sx: 0, sy: 0, sz: 0, asleep: false }); this.pass = this.shot = null; this.settle();
    }
    slide(p, x, z) {
      if (p.act || p.stun > 0 || p.keeper) return false; const l = hyp(x, z) || 1, b = this.ball;
      p.act = { type: 'slide', t: 0, down: 0.60, x: x / l, z: z / l, yaw: Math.atan2(x, z), hit: false, left: (b.x - p.x) * Math.cos(p.yaw) - (b.z - p.z) * Math.sin(p.yaw) > 0 }; this.say('slide', { by: p }); return true;
    }
    sliding(p) {
      const a = p.act, b = this.ball, o = this.owner; if (a.hit || a.t > 0.52 || a.t < 0.06 || b.y > 0.7 || (o && (o.team === p.team || o.holding))) return;
      const foot = 0.62, near = hyp(p.x + a.x * foot - b.x, p.z + a.z * foot - b.z); if (near > 0.85) return; a.hit = true;
      if (o) { if (this.rnd() > (p.you ? 0.86 : 0.7)) return; p.team.stats.tackles++; if (p.you) this.yours.tackles++; o.act = { type: 'trip', t: 0 }; o.stun = 0.95; this.say('tackle', { by: p, slide: true }); }
      this.owner = null; this.fed = null; this.last = p; Object.assign(b, { vx: a.x * 6.2 + (this.rnd() - 0.5) * 2, vy: 0.9, vz: a.z * 6.2 + (this.rnd() - 0.5) * 2, sx: 0, sy: 0, sz: 0, asleep: false }); p.stun = 0.2; this.pass = this.shot = null; this.side = p.team; this.settle();
    }

    // ---------------------------------------------------------------- In the air
    // Get up for a high ball a moment before it arrives.
    leap() {
      if (this.owner || this.phase !== 'play') return; const path = this.path, i = 4 * 3, x = path[i], y = path[i + 1], z = path[i + 2]; if (y < 1.4 || y > 2.45) return;
      for (const p of this.players) { if (p.keeper || p.act || p.stun > 0 || hyp(x - p.x - p.vx * 0.2, z - p.z - p.vz * 0.2) > 0.62 || (this.pass && this.pass.to !== p && this.pass.by.team === p.team && this.time - this.pass.at < 0.3)) continue; p.act = { type: 'head', t: -0.2, done: false, yaw: Math.atan2(this.ball.x - p.x, this.ball.z - p.z) }; }
    }
    nod(p) {
      const b = this.ball, T = p.team, u = up(T, p.z), w = across(T, p.x), want = p.you && this.want && this.time < this.want.until ? this.want.type : '';
      p.act.done = true; if (this.owner || b.y < 1.1 || b.y > 2.6 || hyp(b.x - p.x, b.z - p.z) > 1.0) return;
      if (want) this.want = null; const pass = this.pass; if (pass && pass.by.team === T && pass.by !== p) { T.stats.completed++; if (pass.by.you) this.yours.completed++; this.fed = { by: pass.by, to: p, team: T, at: this.time }; } else if (pass) this.fed = null; this.pass = null; this.shot = null;
      if (want === 'shoot' || (want !== 'pass' && u > 0.84 && Math.abs(w) < 0.42)) {
        const gz = target(T), aim = (this.rnd() < 0.5 ? -1 : 1) * (1.2 + this.rnd() * 1.6), d = hyp(aim - b.x, gz - b.z), off = (p.you ? 0.5 : 0.75 * T.L.shot) * Math.pow(d / 9, 0.8), v = through(b, aim + PS.ai.bell(this.rnd, off), Math.max(0.2, 0.9 + PS.ai.bell(this.rnd, off * 0.7)), gz, 16.5, 0);
        if (v) { T.stats.shots++; if (p.you) this.yours.shots++; this.strike(p, v, 'header'); this.shot = { by: p, at: this.time, on: false }; this.side = T; return; }
      }
      const mate = PS.tactics.best(this, p, want === 'pass'), away = u < 0.34 && !want;
      if (mate && !away) { const d = hyp(mate.x - b.x, mate.z - b.z); T.stats.passes++; if (p.you) this.yours.passes++; this.strike(p, lob(b, mate.x + mate.vx * 0.5, 0.5, mate.z + mate.vz * 0.5, clamp(d * 1.2, 7, 14)), 'header'); this.pass = { by: p, to: mate, x: mate.x, z: mate.z, at: this.time, high: true }; this.side = T; return; }
      this.strike(p, lob(b, p.x + (this.rnd() - 0.5) * 12 + Math.sign(p.x || 1) * 7, 0.4, p.z + T.dir * 17, 13), 'header');
    }

    // ---------------------------------------------------------------- A free ball
    // Who gets to it? ox, oz: where the ball was a moment ago.
    loose(ox, oz) {
      const b = this.ball, sp = hyp(b.vx, b.vz), dx = b.x - ox, dz = b.z - oz, l2 = dx * dx + dz * dz; let best = null, least = 9;
      for (const p of this.players) {
        if (p.stun > 0 || (p.act && BUSY[p.act.type])) continue;
        const k = l2 > 1e-6 ? clamp(((p.x - ox) * dx + (p.z - oz) * dz) / l2, 0, 1) : 1, d = hyp(ox + dx * k - p.x, oz + dz * k - p.z), mine = this.pass && this.pass.to === p, foe = !this.last || this.last.team !== p.team;
        const hands = p.keeper && inBox(p.team, p.x, p.z); if (hands && this.gather(p, d, sp)) return;
        if (b.y > 1.15 || (!mine && sp > 5 && this.pass && this.pass.by.team === p.team && this.time - this.pass.at < 2.5)) continue;
        const reach = (p.you ? 1.0 : 0.82) + (mine ? 0.15 : 0); if (d > reach) continue;
        // A ball that comes too fast can only be blocked.
        const quick = hyp(b.vx - p.vx, b.vz - p.vz), can = mine ? 26 : foe ? 13 : 17;
        if (quick > can) { if (foe && d < 0.55 && this.blocked !== p) { this.blocked = p; if (this.rnd() < 0.72) { this.block(p); return; } } continue; }
        if (d < least && !hands) { least = d; best = p; }                                    // hands: wait until it can be picked up
      }
      if (best) { const hard = sp > 15 && this.pass && this.pass.to === best; this.take(best); if (hard && this.rnd() < 0.2 * best.team.L.pass && !best.you) best.think += 0.25; this.say('touch', { by: best }); }
    }
    block(p) {
      const b = this.ball, a = Math.atan2(b.x - p.x, b.z - p.z) + (this.rnd() - 0.5) * 0.9, v = hyp(b.vx, b.vz) * 0.34; this.last = p; this.fed = null;
      Object.assign(b, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: Math.abs(b.vy) * 0.3 + 1 + this.rnd() * 2, sx: 0, sy: 0, sz: 0 }); this.pass = null; this.shot = null; p.stun = 0.25; this.settle(); this.say('body', { by: p });
    }

    // ---------------------------------------------------------------- Goalkeepers
    // The ball as the goalkeeper's own goal sees it.
    seenBy(T) { const b = copy(this.near, this.ball); return T.dir > 0 ? b : flip(b); }
    stance(p) {
      const s = p.duel.spot, far = p.team.dir < 0, yaw = p.yaw + (far ? Math.PI : 0); s.x = far ? -p.x : p.x; s.z = far ? LEN - p.z : p.z; s.sin = Math.sin(yaw); s.cos = Math.cos(yaw);
    }
    // Where and when the ball passes the goalkeeper: metres to their left, height and seconds from now.
    meeting(p) {
      const b = this.ball, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), rx = b.x - p.x, rz = b.z - p.z, g = copy(this.ghost, b); if (this.owner) return null;
      g.x = rx * cos - rz * sin; g.z = rx * sin + rz * cos; g.vx = b.vx * cos - b.vz * sin; g.vz = b.vx * sin + b.vz * cos; g.sx = b.sx * cos - b.sz * sin; g.sz = b.sx * sin + b.sz * cos;
      return g.z < 0.34 ? null : P.crossing(g, 0.34, true);
    }
    // Is the ball on its way into the goal of T? Gives the spot on the goal line, seen from inside the goal.
    danger(T) {
      if (T.dangerKick === this.kicks && T.dangerAt > this.time - 0.05) return T.danger; T.dangerKick = this.kicks; T.dangerAt = this.time; T.danger = null; if (this.owner) return null;
      const b = this.seenBy(T); if (b.z > 45 || b.vz > -5) return null; const m = P.crossing(b, 0, true); if (!m || m.t > 2.6) return null;
      m.on = Math.abs(m.x) < GOAL.half + 0.1 && m.y < GOAL.height + 0.05; m.close = Math.abs(m.x) < GOAL.half + 0.7 && m.y < GOAL.height + 0.6; return T.danger = m;
    }
    // How fast time runs for you: a shot at you in goal slows it down, so that you can see it and react. dt: real seconds.
    tempo(dt) {
      const p = this.you; let want = 1; if (!p || !p.keeper) return 1;
      if (this.phase === 'play' && this.side !== p.team) { const d = this.danger(p.team); if (d && d.close) { if (this.slowKick !== this.kicks) { this.slowKick = this.kicks; const a = this.meeting(p); this.slow = clamp((a ? Math.min(a.t, d.t) : d.t) / K.levels[this.level].slowdown, K.slowest, 1); } want = this.slow; } }
      return this.rate = want < this.rate ? want : Math.min(want, this.rate + dt * 3.2);
    }
    // Dive: x metres to their left, y height of the gloves. slow: 1 is as quick as it gets. left: seconds until the ball is there.
    dive(p, x, y, slow, left) {
      if (p.act || !p.runner || p.holding) return false; const d = p.duel, r = p.runner; r.diver.reset(); r.diver.now.set(r.now); this.stance(p); d.result = ''; d.held = false; d.live = true; d.miss = 9; d.outline(d.now);
      if (!d.send(clamp(x, -3.45, 3.45), clamp(y, 0.16, 2.3), slow, left)) return false; p.act = { type: 'dive', t: 0 }; p.vx = p.vz = 0; return true;
    }
    // A ball that comes within reach is simply picked up.
    gather(p, d, sp) {
      const b = this.ball, mine = this.pass && this.pass.to === p; if (d > 1.05 || b.y > 2.35 || sp > (mine ? 26 : b.y < 1.6 ? 17 : 13) || p.holding || (this.last === p && p.stun > 0)) return false; this.hold(p); this.say('catch', { power: sp, by: p, easy: sp < 9 }); return true;
    }
    // Down at the feet of an attacker.
    smother(p) {
      const o = this.owner; if (!o || o.team === p.team || p.cool > 0 || p.stun > 0 || p.act) return false; p.cool = 1.2;
      if (this.rnd() > 0.42 + (p.you ? 0.25 : p.team.L.tackle * 0.5)) { p.stun = 0.55; return false; }
      p.team.stats.saves++; if (p.you) this.yours.saves++; o.act = { type: 'trip', t: 0 }; o.stun = 0.9; this.owner = null; this.hold(p); this.say('catch', { power: 6, by: p }); this.say('save', { by: p, caught: true }); return true;
    }
    hold(p) {
      if (this.pass) this.fed = null; this.owner = p; this.last = p; this.side = p.team; this.pass = this.shot = null; p.holding = true; p.since = this.time; p.think = 0.9 + this.rnd() * 0.8; this.kicks++;
      if (p.duel) { p.duel.held = true; p.duel.grip = 0; p.runner.diver.holding = !!(p.act && p.act.type === 'dive'); } this.ball.asleep = true;
    }
    carry(p, dt) { const d = p.duel, b = this.ball; if (!d) { b.x = p.x + Math.sin(p.yaw) * 0.35; b.z = p.z + Math.cos(p.yaw) * 0.35; b.y = 1.1; return; } this.stance(p); copy(d.ball, this.seenBy(p.team)); d.carry(dt); copy(b, d.ball); if (p.team.dir < 0) flip(b); }
    // One small step of the ball against the goalkeeper's body.
    contact(p, f) {
      const d = p.duel, b = this.ball; if (hyp(b.x - p.x, b.z - p.z) > 4.2) return; copy(d.ball, this.seenBy(p.team)); d.events.length = 0; const before = d.result; d.touch(f, 0.02 + (p.you ? PS.LEVELS[this.level].reach : 0)); if (!d.events.length) return;
      copy(b, d.ball); if (p.team.dir < 0) flip(b);
      for (const e of d.events) {
        if (e.type === 'result') continue;
        this.say(e.type, { power: e.power, by: p });
      }
      if (!before && d.result) {
        const mine = this.last && this.last.team === p.team; if (this.shot && !mine) { const s = this.shot; if (!s.on) { s.on = true; s.by.team.stats.onTarget++; if (s.by.you) this.yours.onTarget++; } p.team.stats.saves++; if (p.you) this.yours.saves++; this.say('save', { by: p, caught: d.result === 'catch' }); }
        if (d.result === 'catch') { this.hold(p); d.held = true; } else { this.last = p; this.pass = null; this.shot = null; this.settle(); }
      }
    }

    // Everything the ball does in one picture.
    play(dt) {
      const b = this.ball, ev = this.events, o = this.owner; for (const k of ['x', 'y', 'z']) this.old[k] = this.at[k];
      for (const T of this.teams) { const p = T.players[0]; if (p.duel) { this.stance(p); const d = p.duel, s = d.was; d.was = d.now; d.now = s; d.outline(s); if (p.act && p.act.type === 'dive') { if (!d.result) { const m = this.meeting(p); if (m) { d.meeting = m; d.help(p.you ? PS.LEVELS[this.level].hands : T.L.hands); } } } } }
      if (o && o.act && o.act.type === 'throw') { const a = o.act, u = smooth(a.from, a.from + 0.18, a.t), k = smooth(-0.14, 0, a.t), l = lerp(lerp(0.32, -0.37, u), 0.56, k); b.x = o.x + Math.sin(o.yaw) * l; b.z = o.z + Math.cos(o.yaw) * l; b.y = lerp(lerp(1.0, 1.97, u), 1.86, k); }      // between the hands, behind the head
      else if (o && o.holding) this.carry(o, dt);
      else if (o && this.phase === 'dead') b.vx = b.vy = b.vz = 0;                    // a corner or goal kick: it lies still until it is kicked
      else if (o) this.dribble(o, dt);
      else if (!b.asleep) {
        const ox = b.x, oz = b.z; this.spare += dt; const n = Math.floor(this.spare / P.STEP); this.spare -= n * P.STEP;
        for (let i = 1; i <= n && !this.owner; i++) { roll(b, P.STEP, ev); if (this.phase !== 'play') continue; for (const T of this.teams) if (T.players[0].duel && !b.goal) this.contact(T.players[0], i / n); }
        if (this.phase === 'play' && !this.owner && !b.inside) this.loose(ox, oz);
      }
      this.at.x = b.x; this.at.y = b.y; this.at.z = b.z;
    }

    // ---------------------------------------------------------------- The rules
    rules() {
      const b = this.ball; if (this.phase !== 'play') return;
      if (b.goal) { this.score(b.z < LEN / 2 ? this.teams.find(T => T.dir < 0) : this.teams.find(T => T.dir > 0)); return; }
      if (b.inside) return; const o = this.owner; if (o && o.holding) return;
      const over = R + 0.01, last = this.last || this.players[0];
      if (b.z < -over || b.z > LEN + over) {
        const home = this.teams.find(T => Math.abs(goalOf(T) - b.z) < 20), s = Math.sign(b.x) || 1; if (this.shot && !this.shot.on && Math.abs(b.x) < 9) this.say('miss', { by: this.shot.by, over: b.y > GOAL.height && Math.abs(b.x) < GOAL.half + 0.4 });
        if (last.team === home) this.stop('corner', this.foe(home), s * (HALF - 0.25), goalOf(home) + home.dir * 0.25); else this.stop('goal kick', home, s * 3.2, goalOf(home) + home.dir * 5.4);
      } else if (Math.abs(b.x) > HALF + over) this.stop('throw-in', this.foe(last.team), Math.sign(b.x) * HALF, clamp(b.z, 1.5, LEN - 1.5));
    }

    // Things that are due while a player is busy: the moment of a kick, a header or a throw.
    acts(p) {
      const a = p.act; if (!a) return;
      if (a.type === 'kick') { if (!a.done && a.t >= 0) { a.done = true; if (this.owner === p) { p.holding = false; if (p.duel) p.duel.held = false; a.go(); } } if (a.t > 0.42) p.act = null; }
      else if (a.type === 'slide') { this.sliding(p); if (a.t > a.down + 0.34) p.act = null; }
      else if (a.type === 'poke') { if (a.t > 0.34) p.act = null; } else if (a.type === 'trip') { if (a.t > 0.55) p.act = null; }
      else if (a.type === 'head') { if (!a.done && a.t >= 0) this.nod(p); if (a.t > 0.40) p.act = null; }
      else if (a.type === 'throw' || a.type === 'roll') { if (!a.done && a.t >= 0) { a.done = true; if (this.owner === p) { p.holding = false; if (p.duel) p.duel.held = false; a.go(); } } if (a.t > 0.42) p.act = null; }
      else if (a.type === 'dive') { if (p.runner.landed) { p.act = { type: 'rise', t: 0 }; } else if (a.t > 4) p.act = { type: 'rise', t: 0 }; }
      else if (a.type === 'rise' && !p.runner) p.act = null;
    }

    // ---------------------------------------------------------------- You
    // Which way to run, 0 to 1 on each axis of the pitch.
    steer(x, z, sprint) { const s = this.stick, l = hyp(x, z); s.x = l > 1 ? x / l : x; s.z = l > 1 ? z / l : z; s.sprint = !!sprint; }
    get inPlay() { return this.phase === 'play'; }
    // Your team has the ball, or is about to get it.
    get attacking() { return !!this.you && this.side === this.you.team; }

    drive(dt) {
      const p = this.you, s = this.stick, l = hyp(s.x, s.z), pushed = l > 0.18; if (!p) return; s.idle = pushed ? 0 : s.idle + dt;
      const tired = p.energy <= 0; if (tired) this.puffed = true; else if (p.energy > 0.25) this.puffed = false;
      const sprint = s.sprint && pushed && !this.puffed; p.energy = clamp(p.energy + (sprint ? -dt / 7.5 : dt / 11), 0, 1); this.driving = false;
      if (this.phase === 'goal' || this.phase === 'half' || this.phase === 'full' || this.phase === 'ready' || (this.restart && this.phase === 'dead' && this.restart.taker === p)) return;
      const has = this.owner === p, b = this.ball; if (p.holding && !p.act && this.time - p.since > K.keep) this.punt(p);
      if (p.keeper && has && !p.holding && !p.act && inBox(p.team, p.x, p.z)) this.hold(p);      // back in the box with the ball: pick it up
      // Let go of the stick and your player looks after themselves: they meet a pass, or drift back to their position.
      if (!pushed && (has ? false : s.idle > 0.6 || (this.pass && this.pass.to === p) || (!this.owner && p.meet.t < 1.6 && p.team.first === p))) return;
      this.driving = true; const speed = (sprint ? K.sprint : K.run) * p.pace * 1.02 * (has ? K.withBall : 1) * (pushed ? Math.min(1, l * 1.15) : 0);
      p.face = null; p.goX = pushed ? s.x / l * speed : 0; p.goZ = pushed ? s.z / l * speed : 0;
      if (p.keeper) { const k = p.team, away = up(k, p.z); p.alert = Math.abs(b.z - goalOf(k)) < 32; if (!pushed || speed < 3) p.face = Math.atan2(b.x - p.x, b.z - p.z); if (away > 0.30 && p.goZ * k.dir > 0) p.goZ = 0; const q = this.owner; if (q && q.team !== k && hyp(b.x - p.x, b.z - p.z) < 1.3) this.smother(p); }
      // Running into the player with the ball takes it off them, with a bit of luck.
      const o = this.owner; if (o && o.team !== p.team && !p.keeper && this.phase === 'play' && hyp(b.x - p.x, b.z - p.z) < 1.05 && pushed) this.poke(p);
    }
    // The way you are pointing: the stick, or else the way you face.
    get pointing() { const s = this.stick, l = hyp(s.x, s.z); return l > 0.18 ? { x: s.x / l, z: s.z / l } : { x: Math.sin(this.you.yaw), z: Math.cos(this.you.yaw) }; }
    // The team mate a pass would go to right now.
    get receiver() { return this.you ? PS.tactics.best(this, this.you, true) : null; }

    passYours(windup) {
      const p = this.you, q = this.receiver; if (!q) return p.holding ? this.punt(p) : this.clear(p, windup); const d = hyp(q.x - p.x, q.z - p.z);
      if (p.holding) return this.throwOut(p, q); const spare = PS.tactics.lane(this, p.team, p.x, p.z, q.x + q.vx * 0.6, q.z + q.vz * 0.6, 14); return this.passTo(p, q, d > 30 || (d > 13 && spare < -0.2), windup);
    }
    // power: 0 to 1, from how long you held the button.
    shootYours(power, windup) {
      const p = this.you, T = p.team, a = this.pointing, d = hyp(p.x, target(T) - p.z); if (p.holding) return this.punt(p); if (d > 45) return this.clear(p, windup);
      const right = -T.dir * a.x, side = this.stick.idle > 0.05 ? -Math.sign(this.keeperSide(T)) * 0.86 : clamp(right * 1.9 + across(T, -p.x) * 0.25, -1, 1), keep = PS.LEVELS[this.level].steady, over = clamp((power - 0.78) / 0.22, 0, 1);
      return this.shootAt(p, side * 0.97, 0.3 + power * 1.55 + over * 0.7, 0.35 + power * 0.6, windup, 0.16 + 0.32 * (1 - keep * 1.6) * 0.6 + over * 0.45 + this.pressure(p) * 0.12);
    }
    // Which side of the goal the other goalkeeper is on, as the attackers of T see it.
    keeperSide(T) { const k = this.foe(T).players[0]; return across(T, k.x) || 0.01; }
    // Short: rolled out along the ground. Long: thrown.
    throwOut(p, q) {
      if (p.act) return false; const b = this.ball, d = hyp(q.x - p.x, q.z - p.z);
      p.act = { type: d > 24 ? 'throw' : 'roll', t: d > 24 ? -0.5 : -0.22, from: -0.5, done: false, yaw: Math.atan2(q.x - p.x, q.z - p.z), go: () => {
        const e = hyp(q.x - b.x, q.z - b.z), t = e / 13, x = q.x + q.vx * t * 0.8, z = q.z + q.vz * t * 0.8; let v; if (d > 24) v = lob(b, x, 0.5, z, 17); else { b.y = R; const a = along(hyp(x - b.x, z - b.z), 6.5), l = hyp(x - b.x, z - b.z) || 1; v = { vx: (x - b.x) / l * a.speed, vy: 0, vz: (z - b.z) / l * a.speed }; }
        p.team.stats.passes++; if (p.you) this.yours.passes++; this.strike(p, v); this.pass = { by: p, to: q, x, z, at: this.time, high: d > 24 };
      } }; return true;
    }
    punt(p) {
      const T = p.team, b = this.ball, q = T.players.filter(m => m.role.line > 0.05).sort((a, c) => PS.tactics.space(this, c) - PS.tactics.space(this, a))[0];
      return this.kick(p, 1, Math.atan2(q.x - p.x, q.z - p.z), () => { const far = clamp(hyp(q.x - b.x, q.z - b.z), 25, 52), l = hyp(q.x - b.x, q.z - b.z), x = b.x + (q.x - b.x) / l * far, z = b.z + (q.z - b.z) / l * far, v = through(b, x, 0.8, z, P.slowest(far) * 1.02, 0); if (v) { T.stats.passes++; if (p.you) this.yours.passes++; this.strike(p, v); this.pass = { by: p, to: q, x, z, at: this.time, high: true }; } }, 0.2);
    }

    // The buttons. What they do depends on who has the ball.
    press(name, power) {
      const p = this.you; if (!p || this.phase !== 'play') return ''; const has = this.owner === p, o = this.owner;
      if (name === 'pass') {
        if (has) return p.act && p.act.type === 'kick' ? '' : this.passYours() ? 'pass' : '';
        this.want = { type: 'pass', until: this.time + 0.55 }; if (this.side === p.team) { this.call = this.time; this.say('call', { by: p }); return 'call'; } return '';
      }
      if (name === 'shoot') { if (has) return this.shootYours(power || 0) ? 'shoot' : ''; this.want = { type: 'shoot', power: power || 0.4, until: this.time + 0.7 }; return 'ready'; }
      if (name === 'tackle') { if (has || p.keeper || (o && o.team === p.team)) return ''; const a = this.pointing, b = this.ball, near = hyp(b.x - p.x, b.z - p.z); return this.slide(p, near < 4 ? lerp(a.x, (b.x + b.vx * 0.15 - p.x) / near, 0.6) : a.x, near < 4 ? lerp(a.z, (b.z + b.vz * 0.15 - p.z) / near, 0.6) : a.z) ? 'tackle' : ''; }
      return '';
    }

    // ---------------------------------------------------------------- One picture
    update(dt) {
      this.events.length = 0; this.time += dt; this.since += dt;
      this.clockwork(dt); this.foresee(dt); this.drive(dt); PS.tactics.plan(this, dt); this.leap();
      for (const p of this.players) { this.move(p, dt); this.acts(p); } this.apart();
      for (const T of this.teams) { const p = T.players[0]; if (p.runner) this.body(p, dt); }
      this.play(dt); this.rules(); return this.events;
    }
    // Moves the bones. Goalkeepers always, because the ball bounces off them; the others only when somebody can see them.
    body(p, dt) { const b = this.ball, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), rx = b.x - p.x, rz = b.z - p.z; LOOK.set(rx * cos - rz * sin, b.y, rx * sin + rz * cos); p.runner.update(dt, p, LOOK); }
  }
  const LOOK = new root.THREE.Vector3();

  PS.match = { Match, BUSY, up, across, toX, toZ, goalOf, target, inBox, through, along, lob, angle, AHEAD, EVERY };
})(typeof window === 'undefined' ? globalThis : window);
