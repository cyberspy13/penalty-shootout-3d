// How players move in a match: running, kicking, tackling, heading, throwing, getting up again and celebrating.
// The match decides what they do (p.act); this turns it into a pose. No drawing in here.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const { pose, mix, mirror, AT, SIZE } = PS.rig, M = PS.moves, { STAND, SET, KNEEL, ROAR, FISTS, DESPAIR, SLUMP } = M.poses, shift = M.shift;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  // ---------------------------------------------------------------- Poses
  const READY = pose({                                 // on their toes, waiting for the ball
    hip: [0, 0.905, -0.02], hipRot: [0.16, 0, 0], spine: [0.06, 0, 0], chest: [0.05, 0, 0], head: [-0.14, 0, 0],
    lf: [0.17, 0.085, 0.04], lfRot: [0.04, 0.22, 0], rf: [-0.17, 0.085, -0.05], rfRot: [0.12, -0.22, 0], lk: [0.22, 0, 1], rk: [-0.22, 0, 1],
    lh: [0.34, -0.74, 0.28], rh: [0.34, -0.74, 0.28], le: [0.6, -0.2, -0.9], re: [0.6, -0.2, -0.9], grip: [0.5, 0.5]
  });
  const SLIDE = pose({                                 // sliding in, right leg first, leaning back on the left hand
    hip: [0.04, 0.215, -0.06], hipRot: [-0.92, 0.30, 0.22], spine: [0.34, -0.10, 0], chest: [0.36, -0.14, 0], head: [0.34, 0, 0],
    rf: [-0.05, 0.13, 0.80], rfRot: [-0.75, -0.1, 0], rk: [-0.1, 1, 0.3], lf: [0.20, 0.10, 0.18], lfRot: [0.75, 1.0, 0.5], lk: [1, 0.35, 0.7],
    lh: [0.56, -0.66, -0.52], le: [0.6, 0.2, -1], rh: [0.62, 0.05, 0.42], re: [0.7, -0.6, -0.3], grip: [0.15, 0.4]
  });
  const POKE = pose({                                  // one foot stuck out for the ball
    hip: [0.05, 0.80, -0.02], hipRot: [0.10, -0.18, -0.06], spine: [0.12, 0, 0], chest: [0.12, 0.12, 0], head: [0.10, 0, 0],
    rf: [-0.08, 0.10, 0.66], rfRot: [-0.15, -0.35, 0], rk: [-0.2, 0.2, 1], lf: [0.17, 0.10, -0.20], lfRot: [0.30, 0.35, 0], lk: [0.4, 0, 1],
    lh: [0.80, -0.30, 0.22], rh: [0.78, -0.34, -0.10], le: [0.3, -0.7, -0.5], re: [0.3, -0.7, -0.6], grip: [0.3, 0.3]
  });
  const TRIP = pose({                                  // beaten to the ball, catching their balance
    hip: [0, 0.80, 0], hipRot: [0.52, 0.10, 0.06], spine: [0.26, 0, 0], chest: [0.20, 0, 0], head: [-0.20, 0, 0],
    lf: [0.12, 0.085, 0.36], rf: [-0.13, 0.14, -0.34], rfRot: [0.8, 0, 0], lk: [0.2, 0, 1], rk: [-0.2, 0, 1],
    lh: [0.72, -0.42, 0.42], rh: [0.80, -0.26, 0.20], le: [0.5, -0.4, -0.7], re: [0.5, -0.4, -0.7], grip: [0.1, 0.1]
  });
  const JUMP_BACK = pose({                             // in the air, about to head the ball
    hip: [0, 0.96, -0.04], hipRot: [-0.10, 0, 0], spine: [-0.16, 0, 0], chest: [-0.24, 0, 0], head: [-0.30, 0, 0], air: 1,
    lf: [0.09, -0.72, -0.22], lfRot: [0.9, 0, 0], rf: [-0.09, -0.62, -0.30], rfRot: [0.9, 0, 0], lk: [0.1, 0, 1], rk: [-0.1, 0, 1],
    lh: [0.72, -0.10, 0.34], rh: [0.72, -0.10, 0.34], le: [0.5, -0.8, -0.3], re: [0.5, -0.8, -0.3], grip: [0.8, 0.8]
  });
  const JUMP_NOD = pose({
    hip: [0, 0.96, -0.03], hipRot: [0.14, 0, 0], spine: [0.20, 0, 0], chest: [0.26, 0, 0], head: [0.34, 0, 0], air: 1,
    lf: [0.09, -0.76, 0.06], lfRot: [0.8, 0, 0], rf: [-0.09, -0.70, 0.10], rfRot: [0.8, 0, 0], lk: [0.1, 0, 1], rk: [-0.1, 0, 1],
    lh: [0.60, -0.50, -0.10], rh: [0.60, -0.50, -0.10], le: [0.6, -0.4, -0.8], re: [0.6, -0.4, -0.8], grip: [0.9, 0.9]
  }, JUMP_BACK);
  const THROW_UP = pose({                              // throw-in: the ball behind the head
    hip: [0, 0.93, 0.02], hipRot: [-0.08, 0, 0], spine: [-0.10, 0, 0], chest: [-0.14, 0, 0], head: [0.06, 0, 0], lf: [0.12, 0.085, 0.12], rf: [-0.12, 0.10, -0.16], rfRot: [0.4, 0, 0],
    lh: [-0.02, 0.86, -0.12], rh: [-0.02, 0.86, -0.12], le: [0.9, 0.5, 0.5], re: [0.9, 0.5, 0.5], grip: [0.2, 0.2]
  });
  const THROW_OUT = pose({ hipRot: [0.16, 0, 0], spine: [0.10, 0, 0], chest: [0.16, 0, 0], head: [-0.06, 0, 0], lh: [0.02, 0.66, 0.66], rh: [0.02, 0.66, 0.66], le: [0.8, -0.2, 0.2], re: [0.8, -0.2, 0.2] }, THROW_UP);
  const HOLD = pose({                                  // goalkeeper with the ball safe in both arms
    hip: [0, 0.925, 0], hipRot: [0.06, 0, 0], spine: [0.05, 0, 0], chest: [0.05, 0, 0], lf: [0.15, 0.085, 0.03], rf: [-0.15, 0.085, -0.03],
    lh: [-0.08, -0.40, 0.56], rh: [-0.08, -0.40, 0.56], le: [0.9, -0.5, -0.1], re: [0.9, -0.5, -0.1], lhRot: [0, 0, 0.4], rhRot: [0, 0, -0.4], grip: [0.7, 0.7]
  });
  const ROLL = pose({ hip: [0, 0.78, 0.06], hipRot: [0.42, 0.25, 0], spine: [0.20, 0, 0], chest: [0.16, 0.2, 0], lf: [0.14, 0.085, 0.38], rf: [-0.15, 0.12, -0.40], rfRot: [0.9, 0, 0], rh: [0.05, -0.75, 0.55], lh: [0.5, -0.4, 0.3] }, HOLD);

  // ---------------------------------------------------------------- Running
  // speed, half the way a foot travels on the ground, seconds for two steps
  const GAIT = [[0.4, 0.17, 1.0], [2, 0.33, 0.80], [4, 0.40, 0.68], [6, 0.43, 0.58], [8.6, 0.46, 0.50]];
  function gait(v) {
    let i = 0; while (i < GAIT.length - 2 && v > GAIT[i + 1][0]) i++;
    const a = GAIT[i], b = GAIT[i + 1], k = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  }
  // v: speed. side, ahead: which way they move as they see it, their left is positive. phase: 0 to 1 is two steps.
  function stride(out, phase, v, side, ahead) {
    const [half, period] = gait(v), stance = Math.min(0.64, 2 * half / Math.max(0.3, v * period)), quick = smooth(1.5, 5, v), wave = Math.cos(phase * TAU), slip = Math.abs(side);
    const lift = Math.min(0.42, 0.06 + 0.045 * v);
    const step = (q, f, r, k, s) => {
      q -= Math.floor(q); let along, y, tilt;
      if (q < stance) { const u = q / stance, roll = smooth(0.6, 1, u); along = lerp(half, -half, u); y = 0.085 + 0.06 * roll; tilt = 0.6 * roll - 0.18 * (1 - smooth(0, 0.25, u)); }
      else { const u = (q - stance) / (1 - stance), e = u * u * (3 - 2 * u); along = lerp(-half, half, e); y = 0.085 + 0.06 * (1 - u) * (1 - u) + lift * Math.sin(Math.PI * Math.pow(u, 0.72)); tilt = lerp(0.6, 1.05, smooth(0, 0.35, u)) * (1 - smooth(0.4, 0.9, u)) - 0.18 * smooth(0.8, 1, u); }
      out[AT[f]] = s * lerp(0.085, 0.15, slip) + side * along * 0.75; out[AT[f] + 1] = y; out[AT[f] + 2] = ahead * along;
      out[AT[r]] = ahead < -0.3 ? tilt * 0.4 : tilt; out[AT[r] + 1] = s * 0.05; out[AT[r] + 2] = 0; out[AT[k]] = s * 0.14; out[AT[k] + 1] = 0; out[AT[k] + 2] = 1;
    };
    step(phase, 'lf', 'lfRot', 'lk', 1); step(phase + 0.5, 'rf', 'rfRot', 'rk', -1);
    const lean = ahead * (0.03 + 0.021 * v), twist = wave * quick * Math.max(0.25, Math.abs(ahead));
    out[AT.hip] = 0; out[AT.hip + 2] = 0; out[AT.hip + 1] = lerp(0.945, 0.905, smooth(1, 7, v)) - lerp(0.012, 0.032, quick) * Math.cos((phase * 2 - stance) * TAU);
    out[AT.hipRot] = lean; out[AT.hipRot + 1] = -0.12 * twist; out[AT.hipRot + 2] = -side * 0.018 * v;
    out[AT.spine] = 0.04; out[AT.spine + 1] = 0.08 * twist; out[AT.spine + 2] = 0; out[AT.chest] = 0.04; out[AT.chest + 1] = 0.24 * twist; out[AT.chest + 2] = 0;
    out[AT.head] = -lean * 0.7; out[AT.head + 1] = 0; out[AT.head + 2] = 0;
    const swing = (0.14 + 0.05 * Math.min(v, 7)) * Math.max(0.35, Math.abs(ahead)), up = lerp(-0.90, -0.56, quick);
    for (const [h, e, r, w] of [['lh', 'le', 'lhRot', -wave], ['rh', 're', 'rhRot', wave]]) {
      out[AT[h]] = lerp(0.24, 0.30, quick) + slip * 0.12 - Math.max(0, w) * 0.10 * quick; out[AT[h] + 1] = up + Math.max(0, w) * 0.26 * quick; out[AT[h] + 2] = lerp(0.08, 0.16, quick) + w * swing;
      out[AT[e]] = 0.45; out[AT[e] + 1] = -0.4; out[AT[e] + 2] = -1; out[AT[r]] = out[AT[r] + 1] = out[AT[r] + 2] = 0;
    }
    out[AT.grip] = out[AT.grip + 1] = lerp(0.4, 0.75, quick); out[AT.air] = 0;
    return out;
  }

  // Only the arms and the upper body of a pose.
  const UPPER = []; for (const [n, c] of [['spine', 3], ['chest', 3], ['lh', 3], ['le', 3], ['lhRot', 3], ['rh', 3], ['re', 3], ['rhRot', 3], ['grip', 2]]) for (let i = 0; i < c; i++) UPPER.push(AT[n] + i);
  const mixUpper = (out, p, k) => { for (const i of UPPER) out[i] = lerp(out[i], p[i], k); return out; };

  const KICK = M.planRun(false), GETUP = { down: 0.80, standing: 0.32 };

  class Runner {
    constructor(rig, keeper) {
      this.rig = rig; this.now = pose({}, STAND); this.from = pose({}, STAND); this.a = new Float32Array(SIZE); this.b = new Float32Array(SIZE); this.c = new Float32Array(SIZE);
      this.phase = Math.random(); this.clock = Math.random() * 9; this.act = null; this.fade = 1; this.leanX = this.leanZ = 0; this.pace = 0; this.alert = 0;
      this.diver = keeper ? new M.Keeper(rig) : null;
    }

    // ---- Goalkeepers: the dive itself is the one from the penalties ----
    // x: metres to their left, y: height of the gloves.
    dive(x, y, time, hold) { const d = this.diver; d.reset(); d.now.set(this.now); d.big = 0; return d.dive(x, y, time, hold); }
    // Down on the grass, or back on their feet, and ready to get up?
    get landed() { const d = this.diver; return d.state === 'fall' && (d.full > 0.5 ? d.landed > 0 && d.t - d.landed > (d.holding ? 0.45 : 0.16) : d.t > (d.holding ? 0.45 : 0.30)); }

    // p: the player as the match knows them. look: what they are watching, seen from the player (their left is +x).
    update(dt, p, look) {
      const x = this.rig.extra, act = p.act, out = this.a; this.clock += dt;
      if (act !== this.act) { this.act = act; if (!act || act.type !== 'dive') { this.from.set(this.now); this.fade = 0; } }
      if (act && act.type === 'dive') { const d = this.diver; d.update(dt, look); this.now.set(d.now); this.fade = 1; return; }
      if (act && act.type === 'rise') { if (this.rise(dt, p, act, look)) return; this.fade = 1; }

      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), fwd = p.vx * sin + p.vz * cos, left = p.vx * cos - p.vz * sin, v = Math.hypot(fwd, left);
      // Leaning into turns and starts.
      const k = Math.min(1, dt * 8), ax = dt > 0 ? (left - (this.oldL || 0)) / dt : 0, az = dt > 0 ? (fwd - (this.oldF || 0)) / dt : 0; this.oldL = left; this.oldF = fwd;
      this.leanX += (clamp(ax * 0.012, -0.22, 0.22) - this.leanX) * k; this.leanZ += (clamp(az * 0.012, -0.16, 0.20) - this.leanZ) * k;
      this.pace += (v - this.pace) * Math.min(1, dt * 12);
      this.alert += ((p.alert ? 1 : 0) - this.alert) * Math.min(1, dt * 5);

      const go = smooth(0.25, 1.3, this.pace);
      this.phase += dt / gait(Math.max(0.6, this.pace))[1] * Math.min(1, this.pace / 0.6); this.phase -= Math.floor(this.phase);
      this.idle(this.b, p);
      if (go > 0) { const l = v || 1; stride(this.c, this.phase, Math.max(0.6, this.pace), left / l, fwd / l); if (p.keeper) mixUpper(this.c, SET, this.alert * 0.7); mix(out, this.b, this.c, go); } else out.set(this.b);
      out[AT.hipRot] += this.leanZ * go; out[AT.hipRot + 2] -= this.leanX * go;
      if (p.holding) mixUpper(out, HOLD, 1);

      let watch = p.keeper ? 0.9 : 0.75; x.reach *= Math.exp(-dt * 12); if (x.reach < 0.01) x.reach = 0;
      if (act) watch = this.perform(out, p, act, watch);
      this.fade += dt; if (this.fade < 0.14) mix(out, this.from, out, smooth(0, 0.14, this.fade));
      if (look) x.look.lerp(look, Math.min(1, dt * 16)); x.lookAmount += (watch - x.lookAmount) * Math.min(1, dt * 7);
      this.now.set(out); this.rig.apply(out);
    }

    idle(out, p) {
      const c = this.clock;
      if (p.keeper) mix(out, READY, SET, this.alert); else mix(out, STAND, READY, clamp(0.35 + this.alert * 0.65, 0, 1));
      out[AT.hip + 1] += Math.sin(c * 2.2) * 0.006 + Math.max(0, Math.sin(c * 7)) * 0.014 * this.alert; out[AT.hip] += Math.sin(c * 0.9) * 0.014; out[AT.chest] += Math.sin(c * 2.2) * 0.02;
      return out;
    }

    // Everything on top of standing and running. Returns how closely they watch the ball.
    perform(out, p, act, watch) {
      const t = act.t;
      if (act.type === 'kick') {
        // The kick from the penalties, played on the move: hips stay with the player, the legs do the rest.
        const K = M.kickPose(this.c, clamp(t, -0.2, 0.9), KICK, 0), power = act.power;
        shift(this.b, K, -K[AT.hip], -K[AT.hip + 2]); const q = act.left ? mirror(this.b) : this.b, w = smooth(-0.17, -0.09, t) * (1 - smooth(0.24, 0.44, t));
        mix(out, out, q, w * lerp(0.62, 1, power));
        return 0.9;
      }
      if (act.type === 'slide') {
        const s = act.left ? (this.slideL = this.slideL || mirror(SLIDE)) : SLIDE, down = smooth(0, 0.14, t), up = smooth(act.down, act.down + 0.34, t);
        mix(out, out, s, down * (1 - up)); if (up > 0 && up < 1) out[AT.hip + 1] = Math.max(out[AT.hip + 1], lerp(0.215, 0.92, up)); return 0.8;
      }
      if (act.type === 'poke') { mix(out, out, act.left ? (this.pokeL = this.pokeL || mirror(POKE)) : POKE, smooth(0, 0.10, t) * (1 - smooth(0.18, 0.34, t))); return 1; }
      if (act.type === 'trip') { mix(out, out, TRIP, smooth(0, 0.12, t) * (1 - smooth(0.26, 0.55, t))); return 0.6; }
      if (act.type === 'head') {
        const air = clamp(t + 0.22, 0, 0.52), high = Math.max(0, 2.55 * air - 4.905 * air * air), w = smooth(-0.24, -0.14, t) * (1 - smooth(0.26, 0.40, t));
        mix(this.c, JUMP_BACK, JUMP_NOD, smooth(-0.07, 0.03, t)); mix(out, out, this.c, w); out[AT.hip + 1] += high; if (out[AT.air] < 1) for (const f of ['lf', 'rf']) out[AT[f] + 1] += high * (1 - out[AT.air]);
        return 1 - w * 0.6;
      }
      if (act.type === 'throw') { mix(this.c, THROW_UP, THROW_OUT, smooth(-0.14, 0.05, t)); mix(out, out, this.c, smooth(act.from, act.from + 0.18, t) * (1 - smooth(0.18, 0.42, t))); return 0.3; }
      if (act.type === 'roll') { mix(out, out, ROLL, smooth(-0.2, 0, t) * (1 - smooth(0.12, 0.4, t))); return 0.6; }
      if (act.type === 'joy') {
        if (act.how === 'plane') { mixUpper(out, M.PLANE, smooth(0, 0.35, t)); out[AT.hipRot + 2] += Math.sin(t * 2.6) * 0.20 * smooth(0.3, 1, t); return 0; }
        const k = smooth(0, 0.4, t), hop = Math.abs(Math.sin(t * 5.4 + (act.seed || 0))) * k; mix(out, out, act.how === 'roar' ? ROAR : FISTS, k * (1 - 0.6 * smooth(1.5, 4, this.pace)));
        if (act.how !== 'roar' && this.pace < 2) { out[AT.hip + 1] += hop * 0.16 - 0.03 * k; out[AT.lf + 1] += hop * 0.13; out[AT.rf + 1] += hop * 0.13; out[AT.lfRot] += hop * 0.5; out[AT.rfRot] += hop * 0.5; }
        return 0;
      }
      if (act.type === 'sad') { mix(out, out, t < 1.9 ? DESPAIR : SLUMP, smooth(0, 0.5, t) * (t < 1.9 ? 1 - smooth(1.6, 1.9, t) * 0.4 : lerp(0.6, 1, smooth(1.9, 2.4, t))) * (1 - 0.7 * smooth(1, 3, this.pace))); return 0.15; }
      return watch;
    }

    // Up from the grass after a dive. The player ends up where they landed. Returns false once they stand.
    rise(dt, p, act, look) {
      const x = this.rig.extra, f = this.from, hx = f[AT.hip], hz = f[AT.hip + 2], low = f[AT.hip + 1] < 0.6, total = low ? GETUP.down : GETUP.standing, t = act.t, out = this.a;
      const end = p.holding ? HOLD : READY;
      if (t >= total) {
        const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw); p.x += hx * cos + hz * sin; p.z += hz * cos - hx * sin; p.vx = p.vz = this.oldL = this.oldF = this.pace = 0; p.act = this.act = null; return false;
      }
      if (low) {
        shift(this.b, KNEEL, hx, hz); if (p.holding) mixUpper(this.b, HOLD, 1); mix(out, f, this.b, smooth(0, 0.44, t)); out[AT.air] = f[AT.air] * (1 - smooth(0.04, 0.36, t));
        shift(this.c, end, hx, hz); mix(out, out, this.c, smooth(0.36, total, t));
      } else { shift(this.c, end, hx, hz); mix(out, f, this.c, smooth(0, total, t)); }
      x.reach *= Math.exp(-dt * 10); x.lookAmount += (0.7 - x.lookAmount) * Math.min(1, dt * 5); if (look) x.look.lerp(look, Math.min(1, dt * 10));
      this.now.set(out); this.rig.apply(out); return true;
    }
  }

  PS.runner = { Runner, stride, gait, poses: { READY, SLIDE, POKE, TRIP, JUMP_BACK, JUMP_NOD, THROW_UP, THROW_OUT, HOLD, ROLL }, GETUP };
})(typeof window === 'undefined' ? globalThis : window);
