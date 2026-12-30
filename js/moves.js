// Everything the players do: the run-up and kick, the goalkeeper's stance and dives, celebrations.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const { pose, mix, mirror, track, AT, SIZE } = PS.rig;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0);

  // ---------------------------------------------------------------- Poses
  const STAND = pose({ lf: [0.13, 0.085, 0.02], rf: [-0.14, 0.085, -0.03], lh: [0.26, -0.93, 0.12], rh: [0.26, -0.93, 0.08] });
  const HIPS_ON = pose({                               // hands on hips, waiting
    lf: [0.17, 0.085, 0.03], rf: [-0.18, 0.085, -0.04], hip: [0.02, 0.95, 0], hipRot: [0, 0, 0.03], chest: [0.02, 0, -0.03],
    lh: [0.24, -0.70, 0.08], le: [1, -0.1, -0.35], lhRot: [0, 0.5, -0.9], rh: [0.24, -0.70, 0.08], re: [1, -0.1, -0.35], rhRot: [0, -0.5, 0.9]
  });
  const WAIT = pose({                                  // about to run
    lf: [0.13, 0.085, 0.10], rf: [-0.13, 0.085, -0.14], rfRot: [0.25, -0.2, 0], hip: [0, 0.93, -0.01], hipRot: [0.12, 0, 0], head: [-0.05, 0, 0],
    lh: [0.30, -0.86, 0.22], rh: [0.32, -0.86, 0.05], le: [0.5, -0.1, -1], re: [0.5, -0.1, -1]
  });
  const SET = pose({                                   // goalkeeper on their toes
    hip: [0, 0.79, -0.07], hipRot: [0.34, 0, 0], spine: [0.13, 0, 0], chest: [0.10, 0, 0], head: [-0.40, 0, 0],
    lf: [0.31, 0.085, 0.02], lfRot: [0.10, 0.32, 0], rf: [-0.31, 0.085, 0.02], rfRot: [0.10, -0.32, 0], lk: [0.36, 0, 1], rk: [-0.36, 0, 1],
    lh: [0.52, -0.42, 0.48], le: [0.8, -0.5, -0.5], lhRot: [-0.5, 0.35, 0.35], rh: [0.52, -0.42, 0.48], re: [0.8, -0.5, -0.5], rhRot: [-0.5, -0.35, -0.35], grip: [0.12, 0.12]
  });
  const BIG = pose({                                   // goalkeeper making themselves big
    hip: [0, 0.86, -0.03], hipRot: [0.16, 0, 0], spine: [0.06, 0, 0], head: [-0.18, 0, 0], lf: [0.33, 0.085, 0.02], lfRot: [0, 0.32, 0], rf: [-0.33, 0.085, 0.02], rfRot: [0, -0.32, 0],
    lk: [0.36, 0, 1], rk: [-0.36, 0, 1],
    lh: [0.90, 0.12, 0.22], le: [0.3, -1, -0.3], lhRot: [-0.8, 0.1, 0.5], rh: [0.90, 0.12, 0.22], re: [0.3, -1, -0.3], rhRot: [-0.8, -0.1, -0.5], grip: [0.1, 0.1]
  });
  const LIE = pose({                                   // flat out on the left side after a dive to the left
    hip: [0, 0.165, 0], hipRot: [0.02, 0, -1.60], spine: [0.05, 0, 0.02], chest: [0.06, 0, 0.03], head: [0.1, 0, 0.12], air: 1,
    lf: [0.11, -0.80, 0.06], lfRot: [0.7, 0, 0], rf: [-0.08, -0.68, 0.24], rfRot: [0.6, 0, 0], lk: [0, 0, 1], rk: [0, 0, 1],
    lh: [0.12, 0.80, 0.50], le: [0.5, 0, -0.8], rh: [0.02, 0.62, 0.66], re: [0.9, 0, -0.3], grip: [0.3, 0.3]
  });
  const HUG = pose({                                   // flat out, holding the ball
    hip: [0, 0.165, 0], hipRot: [0.10, 0, -1.55], spine: [0.22, 0, 0], chest: [0.22, 0, 0], head: [0.45, 0, 0], air: 1,
    lf: [0.10, -0.66, 0.30], lfRot: [0.5, 0, 0], rf: [-0.08, -0.58, 0.36], rfRot: [0.5, 0, 0], lk: [0, 0, 1], rk: [0, 0, 1],
    lh: [-0.10, -0.18, 0.62], le: [0.8, -0.5, 0], rh: [-0.10, -0.18, 0.62], re: [0.8, -0.5, 0], grip: [0.8, 0.8]
  });
  const KNEEL = pose({
    hip: [0, 0.50, 0], hipRot: [0.06, 0, 0], lf: [0.15, 0.085, 0.33], rf: [-0.14, 0.11, -0.36], rfRot: [1.0, 0, 0], lk: [0.15, 0.4, 1], rk: [-0.1, -1, 0.7],
    lh: [0.30, -0.75, 0.35], rh: [0.35, -0.80, 0.20], air: 0
  });
  const KNEEL_FIST = pose({ rh: [0.28, 0.42, 0.42], re: [0.9, -0.7, 0.1], lh: [0.45, -0.55, 0.30], le: [1, 0, -0.4], grip: [1, 1], chest: [-0.10, 0.12, 0], head: [-0.15, 0, 0] }, KNEEL);
  const KNEEL_SAD = pose({ hipRot: [0.30, 0, 0], spine: [0.25, 0, 0], chest: [0.25, 0, 0], head: [0.55, 0, 0], lh: [0.12, -0.70, 0.55], rh: [0.12, -0.82, 0.45], grip: [0.6, 0.6] }, KNEEL);
  const ROAR = pose({                                  // arms wide, chest out
    hip: [0, 0.90, 0], hipRot: [-0.04, 0, 0], spine: [-0.12, 0, 0], chest: [-0.18, 0, 0], head: [-0.22, 0, 0], lf: [0.27, 0.085, 0.10], rf: [-0.27, 0.085, -0.06],
    lh: [0.92, 0.22, 0.10], le: [0.1, -1, -0.2], rh: [0.92, 0.22, 0.10], re: [0.1, -1, -0.2], lhRot: [-1.2, 0, 0.2], rhRot: [-1.2, 0, -0.2], grip: [0.1, 0.1]
  });
  const FISTS = pose({                                 // both fists up
    hip: [0, 0.91, 0], spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], head: [-0.25, 0, 0], lf: [0.24, 0.085, 0.05], rf: [-0.24, 0.085, -0.05],
    lh: [0.42, 0.78, 0.18], le: [1, -0.4, 0], rh: [0.42, 0.78, 0.18], re: [1, -0.4, 0], grip: [1, 1]
  });
  const PUMP = pose({ hip: [0, 0.84, 0], hipRot: [0.14, 0, 0], lh: [0.42, 0.10, 0.45], rh: [0.42, 0.10, 0.45], le: [0.8, -0.8, -0.2], re: [0.8, -0.8, -0.2], chest: [0.10, 0, 0], head: [-0.1, 0, 0] }, FISTS);
  const DESPAIR = pose({                               // hands on head
    hip: [0, 0.935, 0], hipRot: [0.05, 0, 0], spine: [0.05, 0, 0], chest: [-0.05, 0, 0], head: [0.28, 0, 0], lf: [0.17, 0.085, 0.05], rf: [-0.17, 0.085, -0.05],
    lh: [0.05, 0.42, 0.13], le: [1, 0.2, 0.25], lhRot: [0, 0.9, 0], rh: [0.05, 0.42, 0.13], re: [1, 0.2, 0.25], rhRot: [0, -0.9, 0], grip: [0.2, 0.2]
  });
  const SLUMP = pose({                                 // beaten: head down, arms hanging
    hip: [0, 0.90, -0.02], hipRot: [0.22, 0, 0], spine: [0.20, 0, 0], chest: [0.16, 0, 0], head: [0.42, 0, 0], lf: [0.20, 0.085, 0.04], rf: [-0.20, 0.085, -0.02],
    lh: [0.14, -0.95, 0.22], rh: [0.14, -0.95, 0.22]
  });
  const CLAP_OPEN = pose({ lh: [0.12, -0.25, 0.68], rh: [0.12, -0.25, 0.68], le: [0.9, -0.6, 0], re: [0.9, -0.6, 0], grip: [0, 0], hip: [0, 0.93, 0], lf: [0.18, 0.085, 0.02], rf: [-0.18, 0.085, -0.02], hipRot: [0.08, 0, 0] });
  const CLAP_SHUT = pose({ lh: [-0.17, -0.22, 0.68], rh: [-0.17, -0.22, 0.68] }, CLAP_OPEN);

  // Same pose, standing somewhere else.
  function shift(out, p, dx, dz) {
    out.set(p);
    out[AT.hip] += dx; out[AT.hip + 2] += dz;
    const ground = 1 - p[AT.air];
    for (const f of ['lf', 'rf']) { out[AT[f]] += dx * ground; out[AT[f] + 2] += dz * ground; }
    return out;
  }

  // ---------------------------------------------------------------- The kick
  // Around the taker: the ball is at 0,0 and the goal is straight ahead (+z). Time 0 is the strike.
  // Right-footed: plants the left foot next to the ball and swings the right.
  const STRIKE = { x: 0.17, y: 0.90, z: -0.20 };       // hips at the moment of contact

  function planRun(long) {
    const start = long ? -1.75 : -1.02, angle = long ? 0.52 : 0.44, top = long ? 3.45 : 3.1, rise = long ? 0.85 : 0.55;
    // Speed builds up smoothly; add it up to know where the hips are.
    const n = 80, dist = new Float32Array(n + 1);
    for (let i = n - 1; i >= 0; i--) {
      const t = start * (1 - (i + 0.5) / n);
      dist[i] = dist[i + 1] + top * smooth(start, start + rise, t) * (-start / n);
    }
    const sx = Math.sin(angle), sz = -Math.cos(angle);
    const hips = (t, out) => {
      const k = clamp((t - start) / -start, 0, 1) * n, i = Math.min(n - 1, Math.floor(k)), s = lerp(dist[i], dist[i + 1], k - i);
      out[0] = STRIKE.x + sx * s; out[1] = STRIKE.z + sz * s; return out;
    };
    const touches = long ? [-1.32, -1.03, -0.74, -0.45, -0.15] : [-0.74, -0.45, -0.15];
    const steps = touches.map((t, i) => {
      const left = (touches.length - 1 - i) % 2 === 0, last = i === touches.length - 1;
      const h = hips(t + 0.085, [0, 0]), s = left ? 1 : -1;
      return { left, touch: t, lift: last ? 0.36 : t + 0.175, x: last ? 0.275 : h[0] + s * 0.085 * Math.cos(angle), z: last ? -0.045 : h[1] + s * 0.085 * Math.sin(angle), yaw: last ? 0.02 : -angle * 0.8 };
    });
    const h0 = hips(start, [0, 0]);
    return { start, angle, steps, hips, x: h0[0], z: h0[1] };
  }

  // The kicking foot: back, through the ball, and up. [time, x, y, z, toe-down]
  const SWING = [[-0.13, -0.06, 0.60, -1.00, 0.9], [-0.055, -0.06, 0.27, -0.56, 0.95], [0, -0.015, 0.145, -0.185, 0.80], [0.055, 0.0, 0.235, 0.20, 0.75], [0.14, 0.05, 0.62, 0.70, 0.6], [0.25, 0.10, 0.93, 0.93, 0.35], [0.40, 0.02, 0.50, 0.94, 0.1], [0.56, -0.07, 0.085, 0.80, 0]];
  function spline(keys, t, c) {
    const n = keys.length;
    if (t <= keys[0][0]) return keys[0][c];
    if (t >= keys[n - 1][0]) return keys[n - 1][c];
    let i = 0; while (t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], k = (t - a[0]) / h, p = keys[i - 1], q = keys[i + 2];
    const m1 = p ? (b[c] - p[c]) / (b[0] - p[0]) : 0, m2 = q ? (q[c] - a[c]) / (q[0] - a[0]) : 0;
    return (2 * k * k * k - 3 * k * k + 1) * a[c] + (k * k * k - 2 * k * k + k) * h * m1 + (3 * k * k - 2 * k * k * k) * b[c] + (k * k * k - k * k) * h * m2;
  }

  // Upper body through the kick.
  const U = (o) => pose(o);
  const BODY = [
    [-0.34, U({ hipRot: [0.16, -0.30, 0], spine: [0.06, 0, 0], chest: [0.04, 0.10, 0], lh: [0.42, -0.55, 0.40], le: [0.6, -0.5, -0.8], rh: [0.45, -0.55, -0.35], re: [0.7, 0, -0.8] })],
    [-0.13, U({ hipRot: [-0.02, -0.58, -0.17], spine: [-0.05, 0.16, 0], chest: [-0.10, 0.34, 0.04], lh: [0.88, 0.16, 0.30], le: [0.2, -0.8, -0.5], rh: [0.55, -0.42, -0.58], re: [0.8, 0.1, -0.5] })],
    [0.0, U({ hipRot: [0.04, -0.16, -0.24], spine: [0.10, 0.02, 0.03], chest: [0.14, 0.08, 0.06], lh: [0.86, 0.05, 0.16], le: [0.2, -0.8, -0.5], rh: [0.66, -0.55, -0.40], re: [0.8, 0.1, -0.5] })],
    [0.14, U({ hipRot: [-0.10, 0.26, -0.18], spine: [0.16, -0.10, 0.03], chest: [0.22, -0.20, 0.05], lh: [0.62, -0.30, 0.40], le: [0.5, -0.6, -0.5], rh: [0.80, -0.30, -0.34], re: [0.6, -0.2, -0.6] })],
    [0.27, U({ hipRot: [-0.14, 0.42, -0.12], spine: [0.14, -0.14, 0.02], chest: [0.20, -0.26, 0.03], lh: [0.42, -0.45, 0.52], le: [0.6, -0.5, -0.5], rh: [0.86, -0.16, -0.20], re: [0.5, -0.4, -0.6] })],
    [0.56, U({ hipRot: [0.12, 0.10, -0.03], spine: [0.08, 0, 0], chest: [0.06, 0, 0], lh: [0.42, -0.72, 0.20], le: [0.6, -0.3, -0.8], rh: [0.46, -0.70, 0.06], re: [0.7, -0.2, -0.7] })],
    [0.95, U({ hipRot: [0.05, 0, 0], lh: [0.30, -0.88, 0.14], rh: [0.32, -0.88, 0.08] })]
  ];
  const AFTER = [[0, STRIKE.x, STRIKE.z], [0.15, 0.15, 0.06], [0.35, 0.11, 0.34], [0.60, 0.07, 0.56], [1.0, 0.07, 0.64]];

  const scratch = new Float32Array(SIZE), h2 = [0, 0];
  // aim: where the shot is going, -1 (kicker's right) to 1 (left). Turns the body a little: the "tell".
  function kickPose(out, t, plan, aim) {
    if (t <= plan.start) { shift(out, WAIT, plan.x, plan.z); out[AT.hipRot + 1] = -plan.angle; turnFeet(out, plan.x, plan.z, -plan.angle); return out; }
    track(BODY, t, out);
    const run = 1 - smooth(-0.42, -0.16, t);
    // Hips: along the run, then carried forward by the kick.
    if (t < 0) plan.hips(t, h2); else { h2[0] = spline(AFTER, t, 1); h2[1] = spline(AFTER, t, 2); }
    let stepY = 0, swing = 0;
    for (const s of plan.steps) {
      stepY -= 0.045 * Math.exp(-Math.pow((t - s.touch - 0.08) / 0.06, 2));
      swing += (s.left ? 1 : -1) * Math.exp(-Math.pow((t - s.touch - 0.08) / 0.11, 2));
    }
    const begin = smooth(plan.start, plan.start + 0.35, t);
    out[AT.hip] = h2[0]; out[AT.hip + 2] = h2[1];
    out[AT.hip + 1] = lerp(0.945, STRIKE.y, smooth(-0.3, -0.05, t)) + stepY + 0.045 * smooth(0.45, 0.95, t) + 0.02 * smooth(0.05, 0.2, t) * (1 - smooth(0.3, 0.5, t));
    if (run > 0) {
      const lean = 0.10 + 0.13 * begin, a = swing * 0.42 * begin;
      const set = (n, i, v) => { out[AT[n] + i] = lerp(out[AT[n] + i], v, run); };
      set('hipRot', 0, lean); set('hipRot', 1, -plan.angle * 0.95 - swing * 0.12); set('hipRot', 2, 0);
      set('spine', 0, 0.05); set('spine', 1, swing * 0.08); set('chest', 1, swing * 0.24); set('chest', 0, 0.05); set('chest', 2, 0); set('head', 0, 0.05);
      set('lh', 0, 0.34); set('lh', 1, lerp(-0.86, -0.50, begin)); set('lh', 2, 0.18 - a);
      set('rh', 0, 0.34); set('rh', 1, lerp(-0.86, -0.50, begin)); set('rh', 2, 0.18 + a);
      for (const e of ['le', 're']) { set(e, 0, 0.45); set(e, 1, -0.45); set(e, 2, -1); }
      out[AT.grip] = lerp(out[AT.grip], 0.8, run); out[AT.grip + 1] = lerp(out[AT.grip + 1], 0.8, run);
    }
    out[AT.hipRot + 1] += aim * 0.22 * smooth(-0.6, -0.1, t) * (1 - smooth(0.3, 0.8, t));
    out[AT.chest + 1] += aim * 0.16 * smooth(-0.6, -0.1, t) * (1 - smooth(0.3, 0.8, t));
    foot(out, t, plan, true, 'lf', 'lfRot', 'lk'); foot(out, t, plan, false, 'rf', 'rfRot', 'rk');
    return out;
  }
  function turnFeet(out, cx, cz, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const f of ['lf', 'rf']) {
      const x = out[AT[f]] - cx, z = out[AT[f] + 2] - cz;
      out[AT[f]] = cx + x * c + z * s; out[AT[f] + 2] = cz - x * s + z * c; out[AT[f + 'Rot'] + 1] += yaw;
    }
    for (const k of ['lk', 'rk']) { const x = out[AT[k]], z = out[AT[k] + 2]; out[AT[k]] = x * c + z * s; out[AT[k] + 2] = -x * s + z * c; }
  }

  function foot(out, t, plan, left, pos, rot, knee) {
    const mine = plan.steps.filter(s => s.left === left), P = AT[pos], R = AT[rot], K = AT[knee];
    shift(scratch, WAIT, plan.x, plan.z); turnFeet(scratch, plan.x, plan.z, -plan.angle);
    // Where this foot stood before its first step.
    let from = { x: scratch[P], z: scratch[P + 2], yaw: scratch[R + 1], lift: (mine[0] ? mine[0].touch : -0.45) - 0.26 }, to = null;
    for (const s of mine) { if (t >= s.touch) from = s; else { to = s; break; } }
    const yawK = Math.sin(-plan.angle), travel = 1 - smooth(-0.35, -0.05, t);
    out[K] = (left ? 0.12 : -0.12) + yawK * travel; out[K + 1] = 0.05; out[K + 2] = 1;
    if (!left && t > from.lift && !to) {                // the kick itself
      const k = smooth(from.lift, -0.13, t);
      if (t < -0.13) {
        const lift = Math.sin(k * Math.PI * 0.5);
        out[P] = lerp(from.x, SWING[0][1], k); out[P + 1] = lerp(0.12, SWING[0][2], lift); out[P + 2] = lerp(from.z, SWING[0][3], k);
        out[R] = lerp(0.5, SWING[0][4], k); out[R + 1] = lerp(from.yaw, -0.35, k); out[R + 2] = 0;
      } else {
        out[P] = spline(SWING, t, 1); out[P + 1] = spline(SWING, t, 2); out[P + 2] = spline(SWING, t, 3);
        out[R] = spline(SWING, t, 4); out[R + 1] = lerp(-0.35, -0.12, smooth(0.1, 0.5, t)); out[R + 2] = 0;
      }
      out[K] = lerp(-0.30, 0.05, smooth(-0.1, 0.1, t)); out[K + 1] = 0.12; out[K + 2] = 1;
      return;
    }
    if (left && t > from.lift && !to && from.touch === -0.15) to = { x: 0.20, z: 0.70, yaw: 0.15, touch: 0.80 };   // steps through after the kick
    if (to && t > from.lift) {
      const u = clamp((t - from.lift) / (to.touch - from.lift), 0, 1), e = u * u * (3 - 2 * u), stride = Math.hypot(to.x - from.x, to.z - from.z);
      const high = clamp(stride * 0.24, 0.05, 0.36);
      out[P] = lerp(from.x, to.x, e); out[P + 2] = lerp(from.z, to.z, e);
      out[P + 1] = 0.085 + 0.055 * (1 - u) * (1 - u) + high * Math.sin(Math.PI * Math.pow(u, 0.78));
      out[R] = lerp(0.62, 0.95, smooth(0, 0.35, u)) * (1 - smooth(0.35, 0.92, u)) - 0.16 * smooth(0.7, 0.95, u); out[R + 1] = lerp(from.yaw, to.yaw, e); out[R + 2] = 0;
    } else {
      const roll = to || from.lift < 1 ? smooth(from.lift - 0.09, from.lift, t) : 0;
      out[P] = from.x; out[P + 2] = from.z; out[P + 1] = 0.085 + 0.055 * roll;
      out[R] = 0.62 * roll; out[R + 1] = from.yaw; out[R + 2] = 0;
    }
  }

  // Running on the spot, for celebrations; the player's position moves along with it.
  function runCycle(out, base, phase, speed) {
    out.set(base);
    const stance = 0.40, period = 0.56, half = speed * stance * period * 0.5;
    const step = (p, f, r, k, s) => {
      p -= Math.floor(p);
      out[AT[f]] = s * 0.09; out[AT[r] + 1] = 0; out[AT[r] + 2] = 0; out[AT[k]] = s * 0.1; out[AT[k] + 1] = 0; out[AT[k] + 2] = 1;
      if (p < stance) {
        const u = p / stance; out[AT[f] + 2] = lerp(half, -half, u); const roll = smooth(0.65, 1, u);
        out[AT[f] + 1] = 0.085 + 0.06 * roll; out[AT[r]] = 0.6 * roll;
      } else {
        const u = (p - stance) / (1 - stance), e = u * u * (3 - 2 * u);
        out[AT[f] + 2] = lerp(-half, half, e); out[AT[f] + 1] = 0.085 + 0.06 * (1 - u) * (1 - u) + Math.min(0.40, 0.09 * speed) * Math.sin(Math.PI * Math.pow(u, 0.75));
        out[AT[r]] = lerp(0.6, 1.0, smooth(0, 0.4, u)) * (1 - smooth(0.4, 0.95, u));
      }
    };
    step(phase, 'lf', 'lfRot', 'lk', 1); step(phase + 0.5, 'rf', 'rfRot', 'rk', -1);
    out[AT.hip] = 0; out[AT.hip + 2] = 0; out[AT.hip + 1] = 0.925 + 0.028 * Math.cos((phase * 2 - 0.55) * Math.PI * 2);
    out[AT.hipRot] = 0.17; out[AT.hipRot + 1] = 0.10 * Math.sin(phase * Math.PI * 2);
    return out;
  }
  const PLANE = pose({ lh: [0.96, 0.10, 0], rh: [0.96, 0.10, 0], le: [0, -1, -0.3], re: [0, -1, -0.3], lhRot: [0, 0, 0], grip: [0.1, 0.1], chest: [-0.06, 0, 0], spine: [-0.03, 0, 0], head: [-0.14, 0, 0] });

  // ---------------------------------------------------------------- Dives
  // How the body lies at full stretch, for gloves at height 0.2, 1.1 and 2.3 m (rows)
  // and 0, 0.9, 1.8, 2.7 and 3.5 m to the side (columns): [hips across, hips up, lean in degrees, bend forward]
  const REACH_X = [0, 0.9, 1.8, 2.7, 3.5], REACH_Y = [0.2, 1.1, 2.3];
  const REACH = [
    [[0, 0.44, 0, 48], [0.20, 0.37, 48, 26], [0.58, 0.27, 82, 8], [1.44, 0.25, 90, 0], [2.24, 0.25, 92, 0]],
    [[0, 0.80, 0, 16], [0.15, 0.78, 14, 14], [0.69, 0.69, 46, 6], [1.50, 0.66, 68, 2], [2.28, 0.74, 74, 0]],
    [[0, 1.03, 0, 0], [0.58, 1.04, 10, 0], [1.24, 1.15, 26, 0], [1.84, 1.35, 42, 0], [2.52, 1.48, 50, 0]]
  ];
  function reachShape(ax, y) {
    let i = 0; while (i < REACH_X.length - 2 && ax > REACH_X[i + 1]) i++;
    const j = y > REACH_Y[1] ? 1 : 0;
    const u = clamp((ax - REACH_X[i]) / (REACH_X[i + 1] - REACH_X[i]), 0, 1.05), v = clamp((y - REACH_Y[j]) / (REACH_Y[j + 1] - REACH_Y[j]), 0, 1);
    return [0, 1, 2, 3].map(c => lerp(lerp(REACH[j][i][c], REACH[j][i + 1][c], u), lerp(REACH[j + 1][i][c], REACH[j + 1][i + 1][c], u), v));
  }

  // Seconds from pushing off to full stretch.
  const diveTime = (ax, y) => 0.235 + 0.070 * ax + 0.02 * Math.max(0, y - 1.2);

  class Keeper {
    constructor(rig) {
      this.rig = rig; this.now = pose({}, SET); this.from = pose({}, SET); this.tmp = new Float32Array(SIZE); this.tmp2 = new Float32Array(SIZE);
      this.target = V(); this.seed = 0; this.rnd = Math.random; this.reset();
    }
    reset() {
      this.state = 'ready'; this.t = 0; this.clock = this.rnd() * 6; this.alert = 0; this.side = 0; this.holding = false; this.mood = '';
      this.x = 0; this.rest = 0; this.rig.extra.reach = 0; this.big = 0; this.goBig = false;
    }
    // Gloves to x (their left is +) and y, after "time" seconds. With "hold" they crouch and wait that much longer first.
    dive(x, y, time, hold) {
      if (this.state !== 'ready') return false;
      this.state = 'dive'; this.t = 0; this.from.set(this.now);
      this.time = time; this.hold = hold || 0;
      this.retarget(x, y);
      this.launchX = this.target.x;
      return true;
    }
    retarget(x, y) {
      this.target.set(x, y, 0.34); this.side = Math.sign(x) || 1;
      const ax = Math.abs(x), s = this.side, [hx, hy, lean, bow] = reachShape(ax, y), full = smooth(0.95, 2.1, ax);
      const jump = Math.max(0, hy - 0.97), low = 1 - smooth(0.3, 0.8, y), rad = Math.PI / 180;
      const legs = {                                       // measured for a dive to the left, mirrored for the right
        lf: [0.12, -0.78 + 0.10 * low, -0.06], rf: [-0.06, -0.60, 0.16]
      };
      const F = pose({
        hip: [hx, hy, lerp(-0.02, 0.05, full)], hipRot: [bow * rad * 0.7, 0, -lean * rad], spine: [bow * rad * 0.3, 0, -0.10 * full], chest: [bow * rad * 0.25, 0, -0.12 * full], head: [-0.1, 0, 0.1 * full],
        lf: full > 0.5 ? legs.lf : [0.30 + hx * 0.75, 0.085 + jump * 1.1, 0.02], rf: full > 0.5 ? legs.rf : [-0.30 + hx * 0.45, 0.085 + jump * 1.2, 0],
        lfRot: full > 0.5 ? [0.85, 0, 0] : [0.5 * smooth(0, 0.2, jump), 0.3, 0], rfRot: full > 0.5 ? [0.85, 0, 0] : [0.35 + 0.4 * smooth(0, 0.2, jump), -0.2, 0],
        lk: [0.25, 0, 1], rk: [-0.05, 0.25, 1], air: full > 0.5 ? 1 : 0,
        lh: [0.15, 0.9, 0.3], rh: [0.05, 0.9, 0.35], le: [0.7, 0, -0.7], re: [0.7, 0, -0.7], grip: [0.05, 0.05]
      });
      // Loading the near leg before the push.
      const load = lerp(0.35, 1, full);
      const L = pose({
        hip: [0.05 + 0.24 * load + hx * 0.10, lerp(0.79, 0.64, load) + 0.05 * jump, -0.03], hipRot: [0.24, 0.10 * load, -0.34 * load], spine: [0.10, 0, -0.10 * load], chest: [0.06, 0, -0.10 * load], head: [-0.3, 0, 0.1],
        lf: [0.36, 0.085, 0.04], lfRot: [0.05, 0.5, 0], rf: [-0.30, 0.10, 0], rfRot: [0.35, -0.2, 0], lk: [0.6, 0, 1], rk: [-0.1, 0, 1],
        lh: [0.62, -0.10, 0.55], rh: [0.20, -0.25, 0.65], le: [0.7, -0.7, -0.3], re: [0.7, -0.7, -0.3], grip: [0.1, 0.1]
      });
      this.F = s > 0 ? F : mirror(F); this.L = s > 0 ? L : mirror(L);
      this.full = full; this.lean = lean * rad; this.F1 = this.F;
    }
    // Share of the dive done: the crouch, the wait if there is one, then the jump.
    progress() {
      const crouch = 0.26 * this.time, t = this.t; if (t <= crouch) return t / this.time;
      if (t <= crouch + this.hold) return 0.26 + 0.05 * (t - crouch) / this.hold;
      const from = this.hold > 0 ? 0.31 : 0.26; return from + (1 - from) * (t - crouch - this.hold) / (this.time - crouch);
    }
    // Let the gloves follow the ball a little.
    adjust(x, y) { if (this.state === 'dive') { this.target.x = x; this.target.y = y; } }

    // ball: where the ball is, measured from the keeper.
    update(dt, ball) {
      const r = this.rig, x = r.extra, p = this.now;
      this.t += dt; this.clock += dt;
      const watch = this.state === 'ready' || this.state === 'dive' ? 1 : this.holding ? 0 : 0.55;
      x.lookAmount += (watch - x.lookAmount) * Math.min(1, dt * 9);
      if (ball) x.look.lerp(ball, Math.min(1, dt * 22));

      if (this.state === 'ready') {
        this.big += ((this.goBig ? 1 : 0) - this.big) * Math.min(1, dt * 5);
        const c = this.clock, bounce = Math.sin(c * 7.2), sway = Math.sin(c * 1.9);
        mix(p, SET, BIG, this.big * 0.85);
        if (this.clap) {
          const k = (Math.sin(c * 15) + 1) / 2; mix(this.tmp, CLAP_OPEN, CLAP_SHUT, k); mix(p, p, this.tmp, this.clap);
        }
        p[AT.hip] += sway * 0.055; p[AT.hip + 1] += bounce * 0.014; p[AT.hipRot + 2] += sway * 0.035;
        p[AT.lf + 1] += Math.max(0, bounce * -sway) * 0.02; p[AT.rf + 1] += Math.max(0, bounce * sway) * 0.02;
        p[AT.lh + 1] += bounce * 0.025; p[AT.rh + 1] -= bounce * 0.02;
        x.reach *= Math.exp(-dt * 10);
      } else if (this.state === 'dive') {
        const u = this.progress();
        const e = u < 1 ? u : 1;
        // Push off, then stretch.
        if (e < 0.26) mix(p, this.from, this.L, smooth(-0.05, 0.27, e));
        else {
          const k = (e - 0.26) / 0.74, ease = 1 - Math.pow(1 - k, 1.7);
          mix(p, this.L, this.F, ease);
          if (this.F[AT.air]) {                            // feet leave the ground one after the other
            const c = smooth(0.12, 0.55, k); p[AT.air] = c;
            for (let i = AT.lf; i < AT.lk; i++) p[i] = lerp(this.L[i], this.F[i], Math.max(ease, c));
          }
        }
        x.reach = smooth(0.02, 0.42, u);
        // The gloves lead the body to the ball.
        const far = 1 - Math.pow(1 - clamp(u / 0.82, 0, 1), 2), fx = this.side * 0.45, fy = lerp(1.05, this.target.y, 0.3);
        this.hands(lerp(fx, this.target.x, far), lerp(fy, this.target.y, far), lerp(0.55, this.target.z, far));
        if (u >= 1) {
          this.state = 'fall'; this.t = 0; this.from.set(p);
          this.vx = this.full > 0.3 ? this.side * lerp(0.6, 2.3, this.full) : 0;
          this.vy = p[AT.hip + 1] > 0.85 ? 0.35 : 0; this.landed = 0; this.y0 = p[AT.hip + 1]; this.x0 = p[AT.hip];
          this.handX = this.target.x; this.handY = this.target.y;
        }
      } else if (this.state === 'fall') this.fall(dt, p, x);
      else if (this.state === 'rise') this.rise(dt, p, x);
      r.apply(p);
    }

    fall(dt, p, x) {
      const t = this.t, standing = this.full <= 0.5;
      if (standing) {                                      // was a jump, a crouch or a side-step: come back to standing
        const down = this.y0 > 0.97 ? 0.42 : 0.55, k = smooth(0, down, t);
        shift(this.tmp, SET, this.x0 * 0.9, 0);
        if (this.y0 < 0.6 && (this.holding || t < 0.8)) { this.tmp.set(this.from); }   // stay down over a low ball
        mix(p, this.from, this.tmp, k);
        x.reach = this.holding ? 1 : 1 - smooth(0.05, 0.4, t);
        if (this.holding) this.hands(p[AT.hip] , p[AT.hip + 1] + 0.30, 0.42);
        if (t > 0.9) this.settle();
        return;
      }
      // Ballistic: the hips fall and drift until they meet the grass.
      this.vy -= 9.81 * dt;
      this.y0 += this.vy * dt; this.x0 += this.vx * dt;
      const floor = 0.165;
      if (this.y0 < floor) { this.y0 = floor; if (this.vy < -1.6) { this.vy *= -0.16; } else this.vy = 0; if (!this.landed) { this.landed = t + 0.0001; this.thud = true; } }
      if (this.landed) this.vx *= Math.exp(-dt * 5.5);
      const lie = this.holding ? HUG : LIE;
      const L = this.side > 0 ? lie : (this.lieR = this.lieR && this.lieFor === lie ? this.lieR : (this.lieFor = lie, mirror(lie)));
      const drop = this.landed ? 1 : clamp(1 - (this.y0 - floor) / Math.max(0.05, this.from[AT.hip + 1] - floor), 0, 1);
      const k = Math.max(drop * 0.75, this.landed ? smooth(-0.1, 0.35, t - this.landed) : 0);
      mix(p, this.from, L, k);
      p[AT.hip] = this.x0; p[AT.hip + 1] = this.y0;
      // Gloves let go of the target and come down with the body.
      const hold = this.holding ? 1 : 1 - smooth(0.10, 0.42, t);
      x.reach = hold;
      if (this.holding) {
        const c = smooth(0, 0.35, t);
        this.hands(lerp(this.handX, this.x0 + this.side * 0.30, c), lerp(this.handY, this.y0 + 0.10, c), lerp(0.34, 0.42, c), 0.085);
      } else this.hands(this.handX + this.vx * t * 0.5, Math.max(0.09, this.handY - 4.9 * t * t), 0.34);
      if (this.landed && t - this.landed > this.rest) this.settle();
    }
    settle() {
      if (this.state === 'rise' || !this.mood) return;
      this.state = 'rise'; this.t = 0; this.from.set(this.now);
    }
    // After the shot: pleased or not. Called once the result is known.
    react(mood) { this.mood = mood; this.rest = mood === 'happy' ? 0.22 : 0.7; if (this.state === 'ready') { this.state = 'rise'; this.t = 0; this.from.set(this.now); this.x0 = this.now[AT.hip]; } }
    rise(dt, p, x) {
      const t = this.t, down = this.from[AT.hip + 1] < 0.6, at = this.x0 || 0;
      x.reach *= Math.exp(-dt * 9);
      const kneel = this.mood === 'happy' ? KNEEL_FIST : KNEEL_SAD;
      if (down) {
        shift(this.tmp, KNEEL, at, 0); shift(this.tmp2, kneel, at, 0);
        const k = smooth(0, 0.5, t);
        mix(p, this.from, this.tmp, k); p[AT.air] = this.from[AT.air] * (1 - smooth(0.05, 0.42, t));
        if (t > 0.38) mix(p, p, this.tmp2, smooth(0.38, 0.66, t));
        if (this.mood === 'happy') {
          p[AT.rh + 1] += 0.16 * Math.sin(Math.max(0, t - 0.6) * 11) * Math.exp(-Math.max(0, t - 0.6) * 1.3);
          if (t > 1.15) { shift(this.tmp, FISTS, at, 0); mix(p, p, this.tmp, smooth(1.15, 1.65, t)); }
        }
      } else {
        const a = this.mood === 'happy' ? FISTS : SLUMP;
        shift(this.tmp, a, at, 0); mix(p, this.from, this.tmp, smooth(0, 0.45, t));
        if (this.mood === 'happy') this.pump(p, t - 0.45);
      }
      if (down && this.mood === 'happy') this.pump(p, t - 1.65);
    }
    pump(p, t) {
      if (t <= 0) return;
      const hop = Math.abs(Math.sin(t * 5.2)) * Math.exp(-t * 0.35);
      p[AT.hip + 1] += hop * 0.16 - 0.03; p[AT.lf + 1] += hop * 0.13; p[AT.rf + 1] += hop * 0.13; p[AT.lfRot] += hop * 0.5; p[AT.rfRot] += hop * 0.5;
    }
    hands(x, y, z, apart) {
      const e = this.rig.extra, a = apart || 0.10, lean = this.state === 'ready' ? 0 : this.lean || 0;
      // Side by side across the line of the arms.
      const cx = Math.cos(lean) * a, cy = Math.sin(lean) * a * (this.side || 1);
      e.reachL.set(x + cx, y - cy, z); e.reachR.set(x - cx, y + cy, z);
      e.palm.set(0, -0.1, 1).normalize();
      e.fingers.set(Math.sin(lean) * (this.side || 1), Math.cos(lean), 0.1).normalize();
      if (y < 0.5 && !this.full) e.fingers.set(0, -1, 0.35).normalize();
    }
  }

  // ---------------------------------------------------------------- The taker
  class Taker {
    constructor(rig) { this.rig = rig; this.now = pose({}, HIPS_ON); this.from = pose({}, HIPS_ON); this.tmp = new Float32Array(SIZE); this.plan = planRun(true); this.reset(true); }
    reset(long) {
      this.plan = planRun(long); this.state = 'wait'; this.t = 0; this.clock = Math.random() * 5; this.aim = 0; this.ready = 0; this.mood = '';
      this.rig.extra.reach = 0; this.move = V(); this.turn = 0; this.rig.group.children[0].position.set(0, 0, 0); this.rig.group.children[0].rotation.y = 0;
    }
    get runTime() { return -this.plan.start; }
    run(aim) { this.state = 'kick'; this.t = this.plan.start; this.aim = aim; this.from.set(this.now); this.begun = 0; }
    react(mood) { this.mood = mood; this.moodAt = this.t; }
    update(dt, look) {
      const p = this.now, x = this.rig.extra, plan = this.plan;
      this.clock += dt; this.t += dt;
      if (look) x.look.lerp(look, Math.min(1, dt * 14));
      let watch = 0.9;
      if (this.state === 'wait') {
        this.ready += dt;
        const c = this.clock, a = smooth(0, 0.6, Math.sin(c * 0.6) + (this.eager ? 2 : 0));
        mix(this.tmp, HIPS_ON, WAIT, this.eager ? 1 : a);
        this.tmp[AT.hip + 1] += Math.sin(c * 2.1) * 0.006; this.tmp[AT.chest] += Math.sin(c * 2.1) * 0.02; this.tmp[AT.hip] += Math.sin(c * 0.9) * 0.015;
        shift(p, this.tmp, plan.x, plan.z); p[AT.hipRot + 1] -= plan.angle; turnFeet(p, plan.x, plan.z, -plan.angle);
      } else if (this.state === 'kick') {
        kickPose(p, this.t, plan, this.aim);
        this.begun += dt;
        if (this.begun < 0.22) mix(p, this.from, p, smooth(0, 0.22, this.begun));
        if (this.t > 0.95) { this.state = 'after'; this.from.set(p); this.t2 = 0; }
      }
      if (this.state === 'after') {
        this.t2 += dt; const t = this.t2, inner = this.rig.group.children[0];
        if (this.mood === 'happy') {
          // Off to the corner with arms out.
          watch = 0;
          const speed = 5.2 * smooth(0.0, 0.7, t), heading = this.away || 0.9;
          this.turn += (heading - this.turn) * Math.min(1, dt * 5);
          this.phase = (this.phase || 0) + dt / 0.56;
          runCycle(this.tmp, PLANE, this.phase, Math.max(1.2, speed));
          const tilt = Math.sin(t * 2.6) * 0.22; this.tmp[AT.hipRot + 2] = tilt;
          // Turn around the hips, not around the penalty spot.
          const cx = this.from[AT.hip], cz = this.from[AT.hip + 2], k = smooth(0, 0.35, t);
          mix(p, this.from, this.tmp, k);
          p[AT.hip] = lerp(this.from[AT.hip], 0, k); p[AT.hip + 2] = lerp(this.from[AT.hip + 2], 0, k);
          this.move.x += Math.sin(this.turn) * speed * dt; this.move.z += Math.cos(this.turn) * speed * dt;
          inner.rotation.y = this.turn * k; inner.position.set(this.move.x + cx * k, 0, this.move.z + cz * k);
        } else {
          const a = this.mood === 'sad' ? DESPAIR : STAND, b = this.mood === 'sad' && t > 1.5 ? SLUMP : a;
          shift(this.tmp, a, 0.07, 0.64); mix(p, this.from, this.tmp, smooth(0, 0.45, t));
          if (b !== a) { shift(this.tmp, b, 0.07, 0.64); mix(p, p, this.tmp, smooth(1.5, 2.1, t)); }
          if (this.mood === 'sad') watch = 0.25;
          p[AT.chest] += Math.sin(this.clock * 2.4) * 0.02;
        }
      }
      x.lookAmount += (watch - x.lookAmount) * Math.min(1, dt * 7);
      this.rig.apply(p);
    }
  }

  // The parts of the goalkeeper that can stop a ball: [name, joint, joint, thickness]
  const SOLID = [
    ['glove', 'wristL', 'palmL', 0.10], ['glove', 'wristR', 'palmR', 0.10], ['arm', 'elbowL', 'wristL', 0.055], ['arm', 'elbowR', 'wristR', 0.055],
    ['arm', 'shoulderL', 'elbowL', 0.065], ['arm', 'shoulderR', 'elbowR', 0.065], ['body', 'hips', 'chest', 0.155], ['body', 'chest', 'neck', 0.165], ['head', 'neck', 'head', 0.105],
    ['leg', 'thighL', 'kneeL', 0.088], ['leg', 'thighR', 'kneeR', 0.088], ['leg', 'kneeL', 'ankleL', 0.062], ['leg', 'kneeR', 'ankleR', 0.062], ['leg', 'ankleL', 'toeL', 0.055], ['leg', 'ankleR', 'toeR', 0.055]
  ];

  PS.moves = { Keeper, Taker, SOLID, diveTime, kickPose, planRun, poses: { STAND, HIPS_ON, WAIT, SET, BIG, LIE, HUG, KNEEL, KNEEL_FIST, KNEEL_SAD, ROAR, FISTS, PUMP, DESPAIR, SLUMP, CLAP_OPEN, CLAP_SHUT }, shift, runCycle, PLANE, STRIKE };
})(typeof window === 'undefined' ? globalThis : window);
