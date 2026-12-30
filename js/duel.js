// One shot at goal: the ball, the goalkeeper, and what happens when they meet.
// No drawing in here, so whole matches can be played out in the tests.
(function (root) {
  const PS = root.PS = root.PS || {}, P = PS.physics, GOAL = PS.GOAL, R = PS.BALL.r, SOLID = PS.moves.SOLID;
  const STAND = 0.35;                    // the goalkeeper stands this far in front of the goal line
  const GLOVES = STAND + 0.34;           // and meets the ball this far in front of it
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;

  class Duel {
    constructor(keeper) {
      this.keeper = keeper; this.events = []; this.rnd = Math.random;
      this.was = new Float32Array(SOLID.length * 6); this.now = new Float32Array(SOLID.length * 6);
      this.at = { x: 0, y: 0, z: 0 };    // where to draw the ball
      this.spot = { x: 0, z: STAND, sin: 0, cos: 1 };      // where the goalkeeper stands and which way they are turned
      this.place(PS.DISTANCE.start);
    }

    // Put the ball down for the next shot.
    place(distance) {
      this.distance = distance; this.ball = P.newBall(0, R, distance);
      this.result = ''; this.held = false; this.frame = ''; this.live = false; this.aim = null; this.meeting = null;
      this.time = 0; this.spare = 0; this.old = { x: 0, y: R, z: distance }; this.grip = 0;
      this.miss = 9;                     // how far the dive was aimed from the ball, in metres
      Object.assign(this.at, this.old); this.outline(this.now);
    }

    // The kick that sends the ball to x, y on the goal line.
    kick(x, y, speed, spin) {
      const v = P.solve({ x: 0, y: R, z: this.distance }, { x, y: Math.max(R + 0.01, y), z: 0 }, speed, spin);
      return v && { v, spin, meeting: P.crossing(Object.assign(P.newBall(0, R, this.distance), { vx: v.vx, vy: v.vy, vz: v.vz, sx: spin.x, sy: spin.y, sz: spin.z }), GLOVES, true) };
    }
    strike(k) {
      Object.assign(this.ball, { vx: k.v.vx, vy: k.v.vy, vz: k.v.vz, sx: k.spin.x, sy: k.spin.y, sz: k.spin.z, asleep: false });
      this.live = true; this.meeting = k.meeting; this.time = 0;
    }

    // Send the goalkeeper to x, y. slow: 1 is a normal dive. left: seconds until the ball gets there.
    send(x, y, slow, left) {
      if (this.keeper.state !== 'ready') return false;
      this.aim = { x, y, slow }; const [time, hold] = this.timing(left); this.keeper.dive(x, y, time, hold);
      return true;
    }
    // Someone who goes early crouches, waits, and springs in time for the ball.
    timing(left) {
      const a = this.aim, t = PS.moves.diveTime(Math.abs(a.x), a.y) * a.slow, time = clamp(left, t, t * 1.35); return [time, Math.max(0, left - time)];
    }
    // The first moments of a dive can still be steered.
    steer(x, y, left) {
      const k = this.keeper; if (k.state !== 'dive' || !this.aim) return;
      this.aim.x = x; this.aim.y = y; k.retarget(x, y); [k.time, k.hold] = this.timing(left + k.t);
    }
    // During a dive the gloves drift towards the ball, up to "hands" metres from where the dive was aimed.
    help(hands) {
      const a = this.aim, m = this.meeting; if (!a || !m || !this.live || this.result || this.keeper.state !== 'dive') return;
      const dx = m.x - a.x, dy = m.y - a.y, d = Math.hypot(dx, dy), k = d > hands ? hands / d : 1;
      this.miss = d; this.keeper.adjust(a.x + dx * k, Math.max(0.12, a.y + dy * k));
    }

    // Move the ball. rate: how fast its clock runs. reach: extra size of the goalkeeper in metres.
    // Call this after the goalkeeper has moved.
    update(dt, rate, reach) {
      const b = this.ball, ev = this.events, swap = this.was; ev.length = 0;
      this.was = this.now; this.now = swap; this.outline(swap);
      if (this.held) this.carry(dt);
      else if (!b.asleep) {
        this.spare += dt * rate; const n = Math.floor(this.spare / P.STEP); this.spare -= n * P.STEP;
        for (let i = 1; i <= n && !this.held; i++) {
          this.old.x = b.x; this.old.y = b.y; this.old.z = b.z;
          const seen = ev.length; P.step(b, P.STEP, ev); this.time += P.STEP;
          if (b.z < 3.2) this.touch(i / n, reach);
          this.judge(seen);
        }
      }
      // Draw between two steps, so slow balls move smoothly too.
      const k = this.held || b.asleep ? 1 : this.spare / P.STEP;
      this.at.x = lerp(this.old.x, b.x, k); this.at.y = lerp(this.old.y, b.y, k); this.at.z = lerp(this.old.z, b.z, k);
      return ev;
    }

    // Where the goalkeeper's arms, legs, head and body are.
    outline(out) {
      const at = this.keeper.rig.at, { x, z, sin, cos } = this.spot;
      for (let i = 0; i < SOLID.length; i++) {
        const a = at[SOLID[i][1]], b = at[SOLID[i][2]], o = i * 6;
        out[o] = x + a.x * cos + a.z * sin; out[o + 1] = a.y; out[o + 2] = z + a.z * cos - a.x * sin; out[o + 3] = x + b.x * cos + b.z * sin; out[o + 4] = b.y; out[o + 5] = z + b.z * cos - b.x * sin;
      }
    }
    // The middle of a glove, seen from the goal.
    palm(which) { const p = this.keeper.rig.at[which], { x, z, sin, cos } = this.spot; return { x: x + p.x * cos + p.z * sin, y: p.y, z: z + p.z * cos - p.x * sin }; }

    touch(f, reach) {
      const b = this.ball, A = this.was, B = this.now; let deep = 0, part = -1, nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < SOLID.length; i++) {
        const o = i * 6, ax = lerp(A[o], B[o], f), ay = lerp(A[o + 1], B[o + 1], f), az = lerp(A[o + 2], B[o + 2], f);
        const ex = lerp(A[o + 3], B[o + 3], f) - ax, ey = lerp(A[o + 4], B[o + 4], f) - ay, ez = lerp(A[o + 5], B[o + 5], f) - az;
        const k = clamp(((b.x - ax) * ex + (b.y - ay) * ey + (b.z - az) * ez) / Math.max(1e-9, ex * ex + ey * ey + ez * ez), 0, 1);
        const dx = b.x - ax - ex * k, dy = b.y - ay - ey * k, dz = b.z - az - ez * k, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const size = R + SOLID[i][3] + (this.result ? 0 : reach * (i < 2 ? 1 : 0.5));
        if (size - d > deep) { deep = size - d; part = i; nx = dx / d; ny = dy / d; nz = dz / d; }
      }
      if (part < 0) return;
      const glove = SOLID[part][0] === 'glove', into = b.vx * nx + b.vy * ny + b.vz * nz;
      if (glove && !this.result && this.clean()) {
        this.held = this.keeper.holding = true; b.asleep = true; this.grip = 0; this.events.push({ type: 'catch', power: -into }); this.end('catch'); return;
      }
      b.x += nx * deep; b.y = Math.max(R, b.y + ny * deep); b.z += nz * deep;
      if (into >= 0) return;
      const spring = -(1 + (glove ? 0.30 : 0.36)) * into, s = Math.sign(b.x) || 1;
      b.vx = (b.vx + nx * spring) * 0.72; b.vy = (b.vy + ny * spring) * 0.72; b.vz = (b.vz + nz * spring) * 0.72;
      b.sx *= 0.2; b.sy *= 0.2; b.sz *= 0.2;
      if (!this.result) {
        // Pushed away from the middle of the goal.
        b.vx += s * (0.8 + 2.4 * this.rnd()); b.vy += 0.6 + 1.6 * this.rnd();
        this.events.push({ type: glove ? 'glove' : 'body', power: -into });
      } else if (into < -2) this.events.push({ type: 'body', power: -into });
      this.clear();
      if (!this.result) this.end('save');
    }

    // A dive aimed close to the ball ends in a catch, a lucky or stretched one in a push.
    clean() {
      const b = this.ball, near = p => Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < 0.38;
      return near(this.palm('palmL')) && near(this.palm('palmR')) && this.miss < 0.20 && Math.abs(b.x) < 2.7 && P.speedOf(b) < 29;
    }

    // Once touched, the ball must not end up in the goal: round the post, over the bar or back out.
    clear() {
      const b = this.ball; if (!P.willScore(b)) return;
      const s = Math.sign(b.x) || 1, wide = GOAL.half + 0.36 - Math.abs(b.x), over = GOAL.height + 0.36 - b.y;
      if (b.z > 0.12 && Math.min(wide, over) < 1.05) {
        const go = clamp(-b.vz, 4.5, 9), t = (b.z + 0.2) / go; b.vz = -go;
        if (wide < over) { b.vx = s * wide / t * 1.1; b.vy = clamp(b.vy, -1, 2.5); } else { b.vy = over / t + 4.9 * t + 0.6; b.vx *= 0.5; }
        if (!P.willScore(b)) return;
      }
      for (const out of [3.5, 6, 9]) { b.vz = out; b.vx = s * 2.6; b.vy = clamp(b.vy, 0.8, 2.4); if (!P.willScore(b)) return; }
    }

    carry(dt) {
      const l = this.palm('palmL'), r = this.palm('palmR'), b = this.ball;
      this.grip = Math.min(1, this.grip + dt * 9); const k = this.grip;
      b.x = lerp(b.x, (l.x + r.x) / 2, k); b.y = Math.max(R, lerp(b.y, (l.y + r.y) / 2, k)); b.z = lerp(b.z, (l.z + r.z) / 2 + 0.05, k);
    }

    // seen: events before this step.
    judge(seen) {
      if (this.result) return;
      const b = this.ball;
      if (b.goal) { this.end('goal'); return; }
      for (let i = seen; i < this.events.length; i++) {
        const e = this.events[i];
        if (e.type === 'post' || e.type === 'bar') { this.frame = e.type; if (!P.willScore(b)) { this.end(e.type); return; } }
      }
      if (b.z < -0.15 && !b.inside) this.end(b.y > GOAL.height && Math.abs(b.x) < GOAL.half + 0.4 ? 'over' : 'wide');
      else if (this.time > 7 || (this.time > 1 && P.speedOf(b) < 0.4 && b.y < R + 0.01)) this.end('wide');
    }
    end(result) { this.result = result; this.events.push({ type: 'result', result }); }

    // ---- The AI goalkeeper ----
    // k: the kick from kick(). Decides which way to go, and when.
    guard(level, k, rnd) {
      const L = PS.LEVELS[level], m = k.meeting || { x: 0, y: 1, t: 1 };
      // How much too late they would be if they waited to see the ball.
      const late = L.aiReaction + PS.moves.diveTime(Math.abs(m.x), m.y) * L.aiDive - m.t, g = PS.ai.planSave(level, this.distance, m, k.spin.y, late, rnd);
      // Someone who has seen where it is going waits for the right moment.
      if (!g.gamble) g.start = Math.max(g.start, m.t - PS.moves.diveTime(Math.abs(g.x), g.y) * L.aiDive * 1.08);
      this.plan = Object.assign(g, { arrives: m.t, slow: L.aiDive }); return this.plan;
    }
    // now: seconds since the kick, negative during the run-up.
    react(now) { const g = this.plan; if (g && this.keeper.state === 'ready' && now >= g.start) this.send(g.x, g.y, g.slow, g.arrives - now); }
  }

  // How fast the ball's clock runs when you are in goal, so that there is time to react. time: how long the ball
  // takes to reach the line in real life.
  function clockRate(level, distance, time) {
    const more = distance < 11 ? lerp(0.8, 1, (distance - 6) / 5) : 1 + 0.3 * (distance - 11) / 24;
    return clamp(time / (PS.LEVELS[level].flight * more), 0.3, 1);
  }

  PS.duel = { Duel, STAND, GLOVES, clockRate };
})(typeof window === 'undefined' ? globalThis : window);
