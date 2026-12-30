// What the computer's players do in a match: where they run, when they pass, shoot and tackle, and how the goalkeepers play.
// Both teams use this, and so do your own legs when you let go of the stick. No drawing in here.
(function (root) {
  const PS = root.PS = root.PS || {}, M = PS.match, { up, across, toX, toZ, goalOf, target, inBox, BUSY } = M, K = PS.MATCH, GOAL = PS.GOAL, LEN = PS.PITCH.length, HALF = PS.PITCH.halfWidth, R = PS.BALL.r;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, hyp = Math.hypot;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const busy = p => !!(p.act && BUSY[p.act.type]), toBall = (m, p) => Math.atan2(m.ball.x - p.x, m.ball.z - p.z);

  // ---------------------------------------------------------------- Judging what they see
  // How likely a shot from x, z goes in with nobody in the way: the more of the goal you see, the better.
  function chance(T, x, z) {
    const d = Math.max(0.6, Math.abs(target(T) - z)), open = Math.abs(Math.atan2(x + GOAL.half, d) - Math.atan2(x - GOAL.half, d)); return Math.min(0.85, 0.62 * Math.pow(open, 1.6));
  }
  // How good it is to have the ball at x, z.
  function worth(T, x, z) { const u = clamp(up(T, z), 0, 1); return 0.012 + 0.11 * u * u + 0.75 * chance(T, x, z); }
  // Metres to the nearest opponent.
  function space(m, p, x, z) { let d = 99; if (x === undefined) { x = p.x; z = p.z; } for (const q of m.foe(p.team).players) d = Math.min(d, hyp(q.x - x, q.z - z)); return d; }
  // Seconds to spare before an opponent of T can get to a ball rolling from one place to another. Below 0 they get there first.
  function lane(m, T, x0, z0, x1, z1, speed) {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2); let spare = 2;
    for (const q of m.foe(T).players) {
      const k = clamp(((q.x + q.vx * 0.2 - x0) * dx + (q.z + q.vz * 0.2 - z0) * dz) / l2, 0, 1); if (k * l < 0.6) continue;
      spare = Math.min(spare, (hyp(x0 + dx * k - q.x, z0 + dz * k - q.z) - 0.85) / 6.2 + 0.10 - k * l / speed);
    }
    return spare;
  }
  // How free the way to the goal is, 1 is empty.
  function open(m, p) {
    const T = p.team, b = m.ball, dx = -b.x, dz = target(T) - b.z, l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2); let free = 1;
    for (const q of m.foe(T).players) { if (q.keeper) continue; const k = ((q.x - b.x) * dx + (q.z - b.z) * dz) / l2; if (k * l < 0.3 || k > 0.96) continue; if (hyp(b.x + dx * k - q.x, b.z + dz * k - q.z) < 1.0 + k * 0.8) free *= k * l < 4.5 ? 0.5 : 0.72; }
    return free;
  }

  // The best team mate to pass to. pointing: only look the way you point the stick.
  function best(m, p, pointing) {
    if (!pointing) { const o = options(m, p); return o ? o.to : null; }
    const a = m.pointing; let top = -99, pick = null;
    for (const q of p.team.players) {
      if (q === p) continue; const x = q.x + q.vx * 0.5, z = q.z + q.vz * 0.5, d = hyp(x - p.x, z - p.z); if (d < 2.5 || d > 55) continue;
      const turn = Math.acos(clamp(((x - p.x) * a.x + (z - p.z) * a.z) / d, -1, 1));
      const s = -turn * 1.7 - Math.abs(d - 14) / 36 + clamp(lane(m, p.team, p.x, p.z, x, z, 13), -0.6, 0.5) * 0.7 - (q.keeper ? 0.9 : 0) - (busy(q) ? 0.8 : 0) + (m.aimed === q ? 0.16 : 0);
      if (s > top) { top = s; pick = q; }
    }
    return m.aimed = pick;
  }
  // Every pass that is on, and the best of them: { to, value, high, safe }.
  function options(m, p) {
    const T = p.team, F = m.foe(T), u = up(T, p.z), loss = 0.012 + 0.07 * (1 - u) * (1 - u); let pick = null;
    for (const q of T.players) {
      if (q === p || busy(q)) continue; const d0 = hyp(q.x - p.x, q.z - p.z); if (d0 < 4 || d0 > 48) continue;
      const time = d0 / 12, x = clamp(q.x + q.vx * time * 0.8, -HALF, HALF), z = clamp(q.z + q.vz * time * 0.8, 1, LEN - 1), d = hyp(x - p.x, z - p.z), room = space(m, p, x, z);
      let safe = smooth(-0.32, 0.42, lane(m, T, p.x, p.z, x, z, 13)) * (d > 30 ? 0.8 : 1), high = false;
      if (d > 15) {                                    // over their heads
        let foe = 99, mate = hyp(q.x - x, q.z - z); for (const f of F.players) foe = Math.min(foe, hyp(f.x - x, f.z - z)); const s = smooth(-1, 6, foe - mate) * 0.74; if (s > safe + 0.12) { safe = s; high = true; }
      }
      if (q.keeper) safe *= 0.75;
      let value = safe * worth(T, x, z) * lerp(0.6, 1, smooth(0.8, 5, room)) - (1 - safe) * loss;
      if (d < 7) value -= 0.012; if (m.fed && m.fed.by === q && m.fed.to === p && m.time - m.fed.at < 2) value -= 0.02;
      if (q.you && !q.keeper) { value = value * (value > 0 ? 1.8 : 1) + 0.022; if (m.call && m.time - m.call < 1.8 && safe > 0.2) value += 0.16; }
      if (!pick || value > pick.value) pick = { to: q, value, high, safe };
    }
    return pick;
  }

  // ---------------------------------------------------------------- The shape of the team
  // A few times a second: who goes to the ball, who covers, who marks whom and where the others belong.
  function organise(m, T) {
    const F = m.foe(T), o = m.owner, dead = m.phase === 'dead', b = dead ? m.restart : m.ball, mine = m.side === T, bu = clamp(up(T, b.z), 0, 1), bw = clamp(across(T, b.x), -1, 1);
    let line = 0.5, runs = 0; for (const q of F.players) if (!q.keeper) line = Math.max(line, up(T, q.z)); for (const p of T.players) if (p.run > 0) runs++;
    for (const p of T.players) {
      if (p.keeper) continue; const f = p.role; p.mark = null;
      let u = lerp(mine ? 0.31 : 0.215, mine ? 0.71 : 0.57, bu) + f.line * (mine ? 0.27 : 0.205), w = f.wide * (mine ? 1 : 0.68) + bw * (mine ? 0.12 : 0.30) * (1 - Math.abs(f.wide) * 0.4);
      if (mine) {
        const far = f.wide * bw < 0 && Math.abs(bw) > 0.3;
        const cross = bu > 0.66 && Math.abs(bw) > 0.34;      // the ball is out on the wing: into the box
        if (cross && f.line > 0) { if (f.id === 'ST') { u = 0.915; w = -bw * 0.10; } else if (far) { u = f.line > 0.5 ? 0.90 : 0.84; w = f.wide * 0.36; } else if (f.line < 0.5) { u = 0.81; w *= 0.5; } }
        else if (bu > 0.68 && f.line > 0) { u = Math.max(u, Math.min(0.92, bu + f.line * 0.06)); if (f.id === 'ST') w = -bw * 0.10; }
        // Up to the last defender, and past them only on a run.
        if (f.line > 0) u = Math.min(u, Math.max(line, bu) + (p.run > 0 ? 0.10 : cross ? 0.05 : 0.004));
        if (!dead && o && o.team === T && !o.holding && f.line > 0 && !p.run && runs < 3 && o !== p && bu > 0.25 && bu < 0.88 && m.rnd() < 0.10 * (1 + f.line)) { p.run = 1.5 + m.rnd() * 1.3; runs++; }
        if (p.run > 0) { u = Math.min(0.95, Math.min(Math.max(line, bu) + 0.10, up(T, p.z) + 0.16)); w = lerp(across(T, p.x), 0, 0.35); }
      }
      if (!p.drift || m.time > p.drift.until) p.drift = { x: (m.rnd() - 0.5) * 5, z: (m.rnd() - 0.5) * 5, until: m.time + 2 + m.rnd() * 3 };
      p.hx = clamp(toX(T, clamp(w, -0.93, 0.93)) + (mine ? p.drift.x : 0), -HALF + 1.5, HALF - 1.5); p.hz = toZ(T, clamp(u, 0.055, 0.955)) + (mine ? p.drift.z : 0);
    }

    // Who goes to the ball.
    const free = T.players.filter(p => !p.keeper && !(busy(p) && p.act.type !== 'slide')), was = T.first; T.first = T.second = null;
    if (!o && !dead) { let t = 99; for (const p of T.players) { if (busy(p)) continue; const c = p.meet.t - (p === was ? 0.15 : 0) + (p.you && !m.driving ? 0.25 : 0); if (c < t) { t = c; T.first = p; } } }
    else if (o && o.team !== T && !o.holding && !dead) {
      const x = b.x + o.vx * 0.4, z = b.z + o.vz * 0.4, cost = p => hyp(x - p.x, z - p.z) / (K.run * p.pace) + (up(T, p.z) > bu + 0.02 ? 0.6 : 0) + p.stun - (p === was ? 0.45 : 0);
      const list = free.filter(p => !p.you || m.driving).map(p => [cost(p), p]).sort((a, c) => a[0] - c[0]); T.first = list[0] ? list[0][1] : null; T.second = list[1] ? list[1][1] : null;
    }

    // The others look after an opponent each, the most dangerous first.
    if (!mine) {
      const left = free.filter(p => p !== T.first && p !== T.second && p.role.line < 0.5 && !(p.you && m.driving)), them = F.players.filter(q => !q.keeper && q !== o && up(T, q.z) < 0.62).sort((a, c) => up(T, a.z) - up(T, c.z));
      for (const q of them) {
        let pick = -1, least = 15; for (let i = 0; i < left.length; i++) { const p = left[i], d = hyp(p.hx - q.x, p.hz - q.z) + 0.4 * hyp(p.x - q.x, p.z - q.z); if (d < least) { least = d; pick = i; } }
        if (pick >= 0) { left[pick].mark = q; left.splice(pick, 1); }
      }
    }
    // Somebody comes to help a team mate who has the ball or is about to throw it in.
    else {
      const x = b.x, z = b.z, list = free.filter(p => p !== o && !(dead && p === m.restart.taker) && !(p.run > 0)).sort((a, c) => hyp(a.hx - x, a.hz - z) - hyp(c.hx - x, c.hz - z));
      for (let i = 0; i < Math.min(dead ? 3 : 2, list.length); i++) {
        const p = list[i]; let top = -9, hx = p.hx, hz = p.hz;
        for (let j = 0; j < 9; j++) {
          const a = j / 9 * Math.PI * 2 + i, r = dead ? 8 + i * 4 : 12, px = clamp(x + Math.sin(a) * r, -HALF + 1.5, HALF - 1.5), pz = clamp(z + Math.cos(a) * r, 3, LEN - 3);
          const s = clamp(lane(m, T, x, z, px, pz, 13), -0.4, 0.5) * 2 + Math.min(space(m, p, px, pz), 6) * 0.12 - hyp(px - p.x, pz - p.z) * 0.07 - hyp(px - p.hx, pz - p.hz) * 0.03 + up(T, pz) * 1.2;
          if (s > top && !T.players.some(q => q !== p && q !== o && hyp(q.x - px, q.z - pz) < 5)) { top = s; hx = px; hz = pz; }
        }
        p.hx = lerp(p.hx, hx, 0.7); p.hz = lerp(p.hz, hz, 0.7);
      }
    }
  }

  // ---------------------------------------------------------------- Without the ball
  // Go somewhere without hurrying more than needed, and stand still when it is close enough.
  function amble(m, p, x, z, hurry) {
    const d = hyp(x - p.x, z - p.z); if (p.rest && d < 2.4) { p.goX = p.goZ = 0; p.face = toBall(m, p); return; }
    p.rest = d < 0.7; const v = hurry && d > 2 ? K.sprint * 0.94 : d > 10 ? K.run : d > 5 ? K.jog : d > 2.5 ? K.jog * 0.7 : K.walk; m.go(p, x, z, v, v < 3.2 ? toBall(m, p) : undefined);
  }
  function hold(m, p, dt) {
    const T = p.team, q = p.mark, near = up(T, m.ball.z); let x = p.hx, z = p.hz; if (x === undefined) { x = p.x; z = p.z; }
    if (p.run > 0) p.run = Math.max(0, p.run - dt);
    if (q) {                                           // between them and the goal, closer the more dangerous it gets
      const gx = -q.x, gz = goalOf(T) - q.z, l = hyp(gx, gz) || 1, off = lerp(1.2, 4, smooth(0.10, 0.42, up(T, q.z))), k = 0.7; x = lerp(x, q.x + q.vx * 0.35 + gx / l * off, k); z = lerp(z, q.z + q.vz * 0.35 + gz / l * off, k);
    }
    p.alert = Math.abs(m.ball.z - p.z) < 26 && m.phase === 'play'; amble(m, p, x, z, p.run > 0 || (m.side !== T && near < 0.42 && up(T, p.z) > near));
  }
  // Fetch a free ball: be where it is going to be.
  function fetch(m, p) {
    const T = p.team, F = m.foe(T).first; let t = p.meet; const h = p.high;
    if (h.t + 0.15 < t.t && (up(T, h.z) > 0.82 || up(T, h.z) < 0.2 || (F && Math.min(F.high.t, F.meet.t) < h.t + 0.7))) t = h;
    const d = hyp(t.x - p.x, t.z - p.z), early = t.t - d / (K.run * p.pace); p.alert = true;
    m.go(p, t.x, t.z, early > 0.9 ? K.jog : early > 0.35 ? K.run : K.sprint, d < 2.5 ? toBall(m, p) : undefined);
    // In a race for the ball nobody slows down.
    if (early < 0.35) { const b = m.ball, x = d > 1.5 ? t.x : b.x + b.vx * 0.3, z = d > 1.5 ? t.z : b.z + b.vz * 0.3, l = hyp(x - p.x, z - p.z) || 1, v = K.sprint * p.pace * Math.min(1, 0.35 + l * 0.8); p.goX = (x - p.x) / l * v; p.goZ = (z - p.z) / l * v; }
  }
  // Close down the player with the ball and try to take it.
  function press(m, p, dt) {
    const T = p.team, o = m.owner, b = m.ball, d = hyp(b.x - p.x, b.z - p.z), lead = clamp(d / 9, 0, 0.55), x = b.x + o.vx * lead, z = b.z + o.vz * lead, gx = -x, gz = goalOf(T) - z, l = hyp(gx, gz) || 1;
    // They stand off for a moment before they go in, longer on easy.
    if (d > 4) p.patience = T.L.think * (0.6 + m.rnd()); else p.patience -= dt; const off = d > 3 ? 1.5 : p.patience > 0 ? 1.25 : 0.25;
    m.go(p, x + gx / l * off, z + gz / l * off, d > 2 ? K.sprint * 0.97 : K.run, d < 4.5 ? toBall(m, p) : undefined); p.alert = true;
    if (d < 1.1 && !(p.patience > 0)) m.poke(p);
    else if (d > 1.3 && d < 2.5 && !p.act && p.cool <= 0 && m.rnd() < dt * T.L.tackle * 1.1 && !inBox(T, p.x, p.z)) { const s = d / 8.5; m.slide(p, b.x + o.vx * s - p.x, b.z + o.vz * s - p.z); p.cool = 2.5; }
  }
  // A few steps behind the first one, in case the ball gets past.
  function cover(m, p) {
    const T = p.team, b = m.ball, gx = -b.x, gz = goalOf(T) - b.z, l = hyp(gx, gz) || 1, off = Math.min(5.5, l * 0.45); p.alert = true;
    m.go(p, b.x + m.owner.vx * 0.5 + gx / l * off, b.z + m.owner.vz * 0.5 + gz / l * off, hyp(b.x - p.x, b.z - p.z) > 9 ? K.sprint * 0.95 : K.run, toBall(m, p));
  }

  // ---------------------------------------------------------------- With the ball
  // Which way to run with the ball: towards the goal, past opponents and away from the lines.
  function dribble(m, p, dt) {
    p.turn = (p.turn || 0) - dt; const T = p.team, F = m.foe(T).players, u = up(T, p.z), w = across(T, p.x);
    if (p.turn <= 0 || p.way === undefined || p.wayAt !== p.since) {
      p.turn = 0.09; const tx = Math.abs(w) > 0.45 && u < 0.84 ? p.x * 0.94 : 0, tz = u > 0.90 ? target(T) - T.dir * 3 : target(T), to = Math.atan2(tx - p.x, tz - p.z); let top = -99, way = to, room = 9;
      for (let i = -6; i <= 6; i++) {
        const a = to + i * 0.3, sx = Math.sin(a), sz = Math.cos(a); let s = Math.cos(i * 0.3) + (p.wayAt === p.since ? 0.18 * Math.cos(a - p.way) : 0), clear = 9;
        for (const q of F) {
          const rx = q.x + q.vx * 0.25 - p.x, rz = q.z + q.vz * 0.25 - p.z, l = rx * sx + rz * sz; if (l < -0.4 || l > 8) continue; const side = Math.abs(rx * sz - rz * sx); if (side < 2.1) { s -= (2.1 - side) / 2.1 * (1 - Math.max(0, l) / 9) * 1.5; clear = Math.min(clear, l); }
        }
        if (Math.abs(p.x + sx * 4) > HALF - 1) s -= 0.9; if (up(T, p.z + sz * 3.5) > 1 - 1 / LEN || up(T, p.z + sz * 3) < 0.01) s -= 1.1;
        if (s > top) { top = s; way = a; room = clear; }
      }
      p.way = way; p.wayAt = p.since; p.room = room;
    }
    const v = (p.room > 6 || m.time < p.boost ? K.sprint : K.run) * K.withBall * p.pace; p.face = null; p.goX = Math.sin(p.way) * v; p.goZ = Math.cos(p.way) * v;
  }
  // Past an opponent with a quick turn: the opponent is left behind for a moment.
  function trick(m, p) {
    const T = p.team, u = up(T, p.z); if (p.you || p.act || u < 0.36 || m.time < (p.trickAt || 0)) return; let q = null, d = 1.9;
    for (const f of m.foe(T).players) { if (f.keeper || f.stun > 0 || f.act) continue; const l = hyp(f.x - p.x, f.z - p.z), front = Math.sin(p.yaw) * (f.x - p.x) + Math.cos(p.yaw) * (f.z - p.z); if (l < d && front > 0) { d = l; q = f; } }
    if (!q) return; p.trickAt = m.time + 2.5; if (m.rnd() < 0.30 + 0.25 * (T.L.tackle - 0.3) + (u > 0.6 ? 0.12 : 0)) { q.stun = 0.65; q.goX *= 0.2; q.goZ *= 0.2; q.cool = Math.max(q.cool, 0.8); p.turn = 0; p.boost = m.time + 0.8; }
  }
  function carry(m, p, dt) {
    trick(m, p);
    p.think -= dt; if (!p.act && p.think <= 0) { p.think = p.team.L.think * (0.75 + 0.6 * m.rnd()) * (hyp(p.x, target(p.team) - p.z) < 19 ? 0.45 : 1); decide(m, p); }
    dribble(m, p, dt);
  }
  function decide(m, p) {
    const T = p.team, u = up(T, p.z), d = hyp(p.x, target(T) - p.z), hot = m.pressure(p), rnd = () => 0.85 + 0.3 * m.rnd(), pass = options(m, p), shot = chance(T, p.x, p.z) * open(m, p);
    const x = p.x + Math.sin(p.way === undefined ? p.yaw : p.way) * 4, z = p.z + Math.cos(p.way === undefined ? p.yaw : p.way) * 4, keep = worth(T, x, z) * (1 - 0.72 * hot) - hot * 0.03 * (1.3 - u);
    if (d < 32 && shot > 0.045 && (shot * rnd() * (m.you && m.you.keeper ? K.inGoal : K.eager) > Math.max(keep, pass ? pass.value : 0) || (d < 13.5 && shot > 0.15))) return shoot(m, p, d);
    // A cross from the wing.
    if (u > 0.77 && Math.abs(p.x) > 12 && (hot > 0.4 || u > 0.87)) {
      const box = T.players.filter(a => a !== p && !busy(a) && up(T, a.z) > 0.845 && Math.abs(a.x) < 12); if (box.length && m.rnd() < 0.75) { const q = box[Math.floor(m.rnd() * box.length)]; return m.passTo(p, q, m.rnd() < 0.72 || Math.abs(q.x - p.x) > 22); }
    }
    if (hot > 0.55 && u < 0.24 && (!pass || pass.safe < 0.6)) return m.clear(p);
    if (pass && pass.value > 0 && (pass.value * rnd() > keep * 1.02 || (hot > 0.7 && pass.safe > 0.55))) return m.passTo(p, pass.to, pass.high);
    return false;
  }
  function shoot(m, p, d) {
    const T = p.team, k = m.keeperSide(T), side = (m.rnd() < 0.72 ? -1 : 1) * (Math.sign(k) || 1), low = m.rnd() < 0.62;
    return m.shootAt(p, side * lerp(0.70, 1, m.rnd()), low ? 0.2 + m.rnd() * 0.5 : 1.1 + m.rnd() * 0.9, clamp(0.30 + d / 34 + (m.rnd() - 0.5) * 0.24, 0.3, 0.95));
  }

  // ---------------------------------------------------------------- Goalkeepers
  function keeper(m, p, dt) {
    const T = p.team, b = m.ball, o = m.owner, gz = goalOf(T), L = T.L, away = Math.abs(b.z - gz); p.alert = away < 34 && !p.holding;
    if (o === p) {                                     // has it
      p.think -= dt; if (p.act) return;
      if (p.holding) m.go(p, clamp(p.x, -9, 9), gz + T.dir * 11, up(T, p.z) * LEN < 10 ? K.jog * 0.7 : 0.1, T.dir > 0 ? 0 : Math.PI); else m.go(p, p.x, p.z + T.dir * 2, K.walk);
      if (p.you || p.think > 0) return; const q = options(m, p); p.think = 0.4;
      if (p.holding) { if (q && q.safe > 0.72 && !q.high && m.rnd() < 0.8) m.throwOut(p, q.to); else m.punt(p); } else if (q && q.safe > 0.6) m.passTo(p, q.to, q.high); else m.clear(p);
      return;
    }
    const F = m.foe(T).first, d = hyp(b.x - p.x, b.z - p.z);
    if (o && o.team !== T && d < 1.3) m.smother(p);
    if (!p.you) { if (save(m, p, L)) return; } else if (m.danger(T) && m.danger(T).close) { p.goX = p.goZ = 0; p.face = toBall(m, p); back(m, p, m.meeting(p)); return; }
    // A free ball they can reach first.
    if (!o && m.phase === 'play') {
      const t = Math.min(p.meet.t, p.high.t) === p.high.t && p.high.t < 9 ? p.high : p.meet, foe = F ? Math.min(F.meet.t, F.high.t) : 9, mate = T.first && T.first !== p ? T.first.meet.t : 9;
      if (t.t < 2.6 && inBox(T, t.x, t.z) && t.t < foe - 0.12 && (t.t < mate + 0.3 || t.t < 1)) { m.go(p, t.x, t.z, K.sprint, toBall(m, p)); return; }
    }
    // Otherwise on the line between the ball and the goal, further out the further away the ball is, or when a striker is alone.
    const bx = b.x, bz = Math.max(0.5, away), l = hyp(bx, bz); let out = l > 55 ? 11 : l > 32 ? lerp(4, 11, (l - 32) / 23) : clamp(l * 0.14, 0.7, 4);
    if (o && o.team !== T && l < 17 && Math.abs(bx) < 11 && alone(m, T, o)) out = Math.max(out, (l - 3.2) * 0.72);
    const x = clamp(bx / l * out, -3.5, 3.5), z = gz + T.dir * Math.max(0.35, bz / l * out), far = hyp(x - p.x, z - p.z); m.go(p, x, z, far > 4 ? K.run : far > 1 ? K.jog : 2.2, toBall(m, p));
  }
  // Nobody of T left between the player with the ball and the goalkeeper.
  function alone(m, T, o) { const l = hyp(o.x, goalOf(T) - o.z); for (const q of T.players) { if (q.keeper) continue; if (hyp(q.x, goalOf(T) - q.z) < l - 0.6 && hyp(q.x - o.x, q.z - o.z) < 6) return false; } return true; }
  // A ball that would go over their head and drop in behind them: back towards the line, eyes on the ball.
  function back(m, p, a) { const off = Math.abs(goalOf(p.team) - p.z) - 0.35; if (!a || a.y < 2.05 || off < 0.05) return false; p.goZ = -p.team.dir * Math.min(4.6, off * 6); return true; }
  // See the shot, move across, and dive when it is time.
  function save(m, p, L) {
    const T = p.team, t = m.danger(T); if (!t || !t.close || p.act) return false;
    if (p.saw !== m.kicks) { p.saw = m.kicks; p.reactAt = m.time + L.react * (0.8 + 0.4 * m.rnd()); p.offX = PS.ai.bell(m.rnd, L.error); p.offY = PS.ai.bell(m.rnd, L.error * 0.7); }
    p.goX *= 0.5; p.goZ *= 0.5; p.face = toBall(m, p); if (m.time < p.reactAt) return true;
    const a = m.meeting(p); if (!a) return false; back(m, p, a); const slow = L.slow, need = PS.moves.diveTime(Math.abs(a.x), a.y) * slow, k = clamp(a.t / 0.7, 0.5, 1.6);
    // Plenty of time: a few steps to the side first.
    if (a.t > need + 0.22 && Math.abs(a.x) > 0.3) { const v = Math.min(3.6, Math.abs(a.x) * 3) * Math.sign(a.x); p.goX = Math.cos(p.yaw) * v; if (a.y < 2.05) p.goZ = -Math.sin(p.yaw) * v; return true; }
    if (a.t > need + 0.10) return true;
    if (Math.abs(a.x) < 4.4 && a.y < 3) m.dive(p, a.x + p.offX * k, a.y + p.offY * k, slow, a.t); return true;
  }

  // ---------------------------------------------------------------- Getting the ball back into play
  function restart(m, dt) {
    const r = m.restart, T = r.team, p = r.taker, b = m.ball; if (busy(p) || p.act) return;
    if (r.type === 'corner') {
      if (!r.set) return void amble(m, p, r.x, r.z, true); p.goX = p.goZ = 0; if (m.since < 1.35) return;
      const list = T.players.filter(q => q !== p && !q.keeper && up(T, q.z) > 0.80), q = list[Math.floor(m.rnd() * list.length)] || T.players.find(a => a.role.id === 'ST');
      m.owner = p; m.kick(p, 0.6, Math.atan2(q.x - p.x, q.z - p.z), () => {
        const x = q.x * 0.9 + PS.ai.bell(m.rnd, 0.9), z = target(T) - T.dir * clamp(Math.abs(target(T) - q.z) - 0.8 + PS.ai.bell(m.rnd, 0.7), 5, 14), d = hyp(x - b.x, z - b.z), v = M.through(b, x, 1.95, z, PS.physics.slowest(d) * 1.12, Math.sign(b.x) * T.dir * 25); if (!v) return;      // bending away from the goal, so it never leaves the pitch first
        T.stats.passes++; m.strike(p, v); m.pass = { by: p, to: q, x, z, at: m.time, high: true }; m.side = T;
      }, 0.22);
      return;
    }
    if (r.type === 'throw-in') {
      const s = Math.sign(r.x), x = s * (HALF + 0.35), d = hyp(x - p.x, r.z - p.z); if (d > 0.5 && m.since < 7) { m.go(p, x, r.z, d > 3 ? K.run : K.jog); return; }
      if (m.since < 1.1) { p.goX = p.goZ = 0; return; } if (d > 0.5) { p.x = x; p.z = r.z; } p.goX = p.goZ = 0;
      const q = thrown(m, p); if (!q) return; Object.assign(b, { x: p.x, y: 1.5, z: p.z, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, asleep: true, inside: false, goal: false }); m.settle(); m.owner = p;
      p.act = { type: 'throw', t: -0.95, from: -0.95, done: false, yaw: Math.atan2(q.x - p.x, q.z - p.z), go: () => {
        const n = thrown(m, p, q) || q, d2 = hyp(n.x - b.x, n.z - b.z), sp = clamp(5.5 + d2 * 0.42, 7, 13), t = d2 / sp, v = M.lob(b, n.x + n.vx * t * 0.8, 0.6, n.z + n.vz * t * 0.8, sp); T.stats.passes++; m.strike(p, v, 'throw'); m.pass = { by: p, to: n, x: n.x, z: n.z, at: m.time, high: d2 > 9 }; m.side = T;
      } };
      return;
    }
    // Goal kick: the ball goes on the grass and the goalkeeper runs up.
    const bx = r.x, bz = r.z - T.dir * 0.55, d = hyp(bx - p.x, bz - p.z);
    if (!r.set && (d < 5 || m.since > 5)) { r.set = true; Object.assign(b, PS.physics.newBall(r.x, R, r.z), { grass: K.grass }); m.settle(); }
    if (d > 0.4 && m.since < 8) { m.go(p, bx, bz, d > 3 ? K.run : K.jog); return; } if (d > 0.4) { p.x = bx; p.z = bz; }
    p.goX = p.goZ = 0; p.face = T.dir > 0 ? 0 : Math.PI; if (!r.set || m.since < 2.2) return;
    if (p.you) { m.enter('play'); m.hold(p); return; }              // you decide what to do with it
    m.owner = p; m.last = p; const q = options(m, p); if (q && q.safe > 0.7 && !q.high && m.rnd() < 0.6) m.passTo(p, q.to, false); else m.punt(p);
  }
  // Who gets the throw? was: keep looking at this one unless somebody else is clearly better.
  function thrown(m, p, was) {
    let top = -99, pick = null; for (const q of p.team.players) { if (q === p || busy(q)) continue; const d = hyp(q.x - p.x, q.z - p.z); if (d < 3 || d > 24 || (q.keeper && d < 12)) continue; const s = Math.min(space(m, q), 5) * 0.3 - Math.abs(d - 10) * 0.06 + up(p.team, q.z) + (q === was ? 0.8 : 0) + (q.you ? 0.35 : 0) + (q.you && m.call && m.time - m.call < 3 ? 1.2 : 0); if (s > top) { top = s; pick = q; } }
    return pick || (m.since > 4 ? p.team.players.filter(q => q !== p).sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z))[0] : null);
  }

  // ---------------------------------------------------------------- After a goal, at half-time and at the end
  function party(m, p, dt) {
    const s = m.scorer, T = s.team, t = m.since, c = m.corner; if (busy(p) && p.act.type !== 'joy' && p.act.type !== 'sad') return;
    if (p.team !== T) { if (!p.act && t > 0.25 + (p.id % 5) * 0.12) p.act = { type: 'sad', t: 0 }; if (t > 2.4) m.go(p, p.x * 0.98, lerp(p.z, LEN / 2, 0.06), 1.1); else p.goX = p.goZ = 0; return; }
    if (p === s) {
      if (!p.act && t > 0.35) p.act = { type: 'joy', t: 0, how: 'plane' }; const d = m.go(p, c.x, c.z, 5.6);
      if (d < 1.2 || t > 3.4) { p.goX = p.goZ = 0; if (p.act && p.act.how === 'plane') p.act = { type: 'joy', t: 0, how: 'roar' }; p.face = Math.atan2(c.x * 0.6 - p.x, target(T) - T.dir * 26 - p.z); } return;
    }
    if (!p.act && t > 0.3 + (p.id % 4) * 0.15) p.act = { type: 'joy', t: 0, how: 'fists', seed: p.id };
    if (p.keeper) { p.goX = p.goZ = 0; return; } const a = p.id * 2.4, r = 2 + (p.id % 3) * 0.7, x = s.x - Math.sign(c.x) * Math.abs(Math.sin(a)) * r, z = s.z + Math.cos(a) * r - T.dir * 0.6; if (hyp(x - p.x, z - p.z) > 1) m.go(p, x, z, K.run * 0.95); else { p.goX = p.goZ = 0; p.face = Math.atan2(s.x - p.x, s.z - p.z); }
  }
  function off(m, p) {
    if (busy(p) && p.act.type !== 'joy' && p.act.type !== 'sad') return; const lead = p.team.score - m.foe(p.team).score;
    if (m.phase === 'full' && lead) { if (!p.act && m.since > 0.3 + (p.id % 6) * 0.1) p.act = { type: lead > 0 ? 'joy' : 'sad', t: 0, how: p.id % 3 ? 'fists' : 'roar', seed: p.id }; p.goX = p.goZ = 0; return; }
    m.go(p, -HALF - 1, lerp(p.z, LEN / 2, 0.5), K.walk * 0.9);
  }

  // ---------------------------------------------------------------- Everybody, every picture
  function plan(m, dt) {
    const live = m.phase === 'play' || m.phase === 'dead';
    if (live) for (const T of m.teams) { T.tick -= dt; if (T.tick <= 0 || T.sawSide !== m.side || T.sawKick !== m.kicks) { T.tick = 0.16 + m.rnd() * 0.06; T.sawSide = m.side; T.sawKick = m.kicks; organise(m, T); } }
    if (m.phase === 'dead') restart(m, dt);
    for (const p of m.players) {
      if (p === m.you && m.driving) continue;
      if (m.phase === 'ready') { p.goX = p.goZ = 0; p.face = toBall(m, p); p.alert = !p.keeper; }
      else if (m.phase === 'goal') party(m, p, dt);
      else if (!live) off(m, p);
      else if (m.phase === 'dead' && m.restart.taker === p) continue;
      else if (busy(p)) continue;
      else if (p.keeper) keeper(m, p, dt);
      else if (m.owner === p) carry(m, p, dt);
      else {
        const T = p.team, o = m.owner, pass = m.pass;
        if (m.phase === 'play' && !o) {
          // The one the pass is meant for goes to it; the others leave it to them, unless they are much slower.
          const theirs = pass && pass.by.team === T && m.time - pass.at < 3 ? pass.to : null, yours = m.you && m.you.team === T && m.driving && m.you !== p && m.you.meet.t < p.meet.t + 0.35;
          if (theirs === p || (T.first === p && !(theirs && theirs !== p && theirs.meet.t < p.meet.t + 0.9) && !yours) || (T.first && T.first.you && !m.driving && !yours && nearest(T) === p && p.meet.t < T.first.meet.t + 0.2)) { fetch(m, p); continue; }
        } else if (m.phase === 'play' && o.team !== T && !o.holding && !p.you) { if (T.first === p) { press(m, p, dt); continue; } if (T.second === p) { if (T.first && T.first.you && hyp(T.first.x - o.x, T.first.z - o.z) > 4) press(m, p, dt); else cover(m, p); continue; } }
        hold(m, p, dt);
      }
    }
  }
  // The computer's player who can get to a free ball first.
  function nearest(T) { let t = 99, pick = null; for (const p of T.players) if (!p.you && !p.keeper && p.meet.t < t) { t = p.meet.t; pick = p; } return pick; }

  PS.tactics = { plan, best, options, lane, space, chance, worth, organise };
})(typeof window === 'undefined' ? globalThis : window);
