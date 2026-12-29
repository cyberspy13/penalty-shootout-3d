// Poses a player. A pose says where the hips, hands and feet are; the rig works out how the
// spine, elbows and knees must bend to get there.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const J = PS.body.JOINTS, INDEX = PS.body.INDEX;
  const V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0), Q = () => new T.Quaternion();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---- Poses ----
  // Angles are [forward, left turn, right lean] in radians.
  // Hands are [out, up, forward] from the shoulder, as a share of the arm's length.
  // Feet are ankle positions on the ground around the player, or measured from the hips when "air" is 1.
  const LAYOUT = [
    ['hip', 3], ['hipRot', 3], ['spine', 3], ['chest', 3], ['head', 3],
    ['lf', 3], ['lfRot', 3], ['rf', 3], ['rfRot', 3], ['lk', 3], ['rk', 3],
    ['lh', 3], ['le', 3], ['lhRot', 3], ['rh', 3], ['re', 3], ['rhRot', 3],
    ['grip', 2], ['air', 1]
  ];
  const AT = {}; let SIZE = 0;
  for (const [n, c] of LAYOUT) { AT[n] = SIZE; SIZE += c; }

  const NEUTRAL = {
    hip: [0, 0.955, 0], hipRot: [0, 0, 0], spine: [0.02, 0, 0], chest: [0.03, 0, 0], head: [0, 0, 0],
    lf: [0.12, 0.085, 0], lfRot: [0, 0.18, 0], rf: [-0.12, 0.085, 0], rfRot: [0, -0.18, 0], lk: [0.15, 0, 1], rk: [-0.15, 0, 1],
    lh: [0.20, -0.95, 0.10], le: [0.35, 0, -1], lhRot: [0, 0, 0], rh: [0.20, -0.95, 0.10], re: [0.35, 0, -1], rhRot: [0, 0, 0],
    grip: [0.35, 0.35], air: [0]
  };

  function pose(changes, base) {
    const out = base ? Float32Array.from(base) : new Float32Array(SIZE);
    if (!base) for (const [n] of LAYOUT) out.set(NEUTRAL[n], AT[n]);
    for (const n of Object.keys(changes || {})) {
      if (AT[n] === undefined) throw new Error('Unknown pose part: ' + n);
      out.set([].concat(changes[n]), AT[n]);
    }
    return out;
  }

  function mix(out, a, b, k) { for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; }

  // The same pose seen in a mirror.
  const SWAP = [['lf', 'rf'], ['lfRot', 'rfRot'], ['lk', 'rk'], ['lh', 'rh'], ['le', 're'], ['lhRot', 'rhRot']];
  function mirror(p) {
    const o = Float32Array.from(p), neg = (n, i) => { o[AT[n] + i] = -o[AT[n] + i]; };
    for (const [l, r] of SWAP) for (let i = 0; i < 3; i++) { o[AT[l] + i] = p[AT[r] + i]; o[AT[r] + i] = p[AT[l] + i]; }
    neg('hip', 0);
    for (const n of ['hipRot', 'spine', 'chest', 'head', 'lfRot', 'rfRot']) { neg(n, 1); neg(n, 2); }
    for (const n of ['lf', 'rf', 'lk', 'rk']) neg(n, 0);
    o[AT.grip] = p[AT.grip + 1]; o[AT.grip + 1] = p[AT.grip];
    return o;
  }

  // Smooth movement through a list of [time, pose].
  function track(keys, t, out) {
    const n = keys.length;
    out = out || new Float32Array(SIZE);
    if (t <= keys[0][0]) { out.set(keys[0][1]); return out; }
    if (t >= keys[n - 1][0]) { out.set(keys[n - 1][1]); return out; }
    let i = 0; while (t > keys[i + 1][0]) i++;
    const [t1, p1] = keys[i], [t2, p2] = keys[i + 1], h = t2 - t1, k = (t - t1) / h, k2 = k * k, k3 = k2 * k;
    const before = i > 0 ? keys[i - 1] : null, after = i < n - 2 ? keys[i + 2] : null;
    const a = 2 * k3 - 3 * k2 + 1, b = k3 - 2 * k2 + k, c = -2 * k3 + 3 * k2, d = k3 - k2;
    for (let q = 0; q < SIZE; q++) {
      const m1 = before ? (p2[q] - before[1][q]) / (t2 - before[0]) : 0, m2 = after ? (after[1][q] - p1[q]) / (after[0] - t1) : 0;
      out[q] = a * p1[q] + b * h * m1 + c * p2[q] + d * h * m2;
    }
    return out;
  }

  // ---- Bending arms and legs ----
  const UPPER = Math.abs(J.foreL[0] - J.armL[0]), FORE = Math.abs(J.handL[0] - J.foreL[0]);
  const THIGH = J.thighL[1] - J.shinL[1], SHIN = J.shinL[1] - J.footL[1], ARM = UPPER + FORE;
  const off = (a, b) => V(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]);
  const OFF = {
    spine: off('spine', 'hips'), chest: off('chest', 'spine'), neck: off('neck', 'chest'), head: off('head', 'neck'),
    clavL: off('clavL', 'chest'), clavR: off('clavR', 'chest'), armL: off('armL', 'clavL'), armR: off('armR', 'clavR'),
    thighL: off('thighL', 'hips'), thighR: off('thighR', 'hips')
  };

  const m4 = new T.Matrix4(), a1 = V(), a2 = V(), a3 = V(), e1 = new T.Euler();
  // The turn that takes the limb's resting direction and hinge to the wanted ones.
  function turnTo(out, dir, hinge, restDir, restHinge) {
    a1.crossVectors(dir, hinge); m4.makeBasis(dir, hinge, a1); out.setFromRotationMatrix(m4);
    a2.crossVectors(restDir, restHinge); m4.makeBasis(restDir, restHinge, a2); q9.setFromRotationMatrix(m4).invert();
    return out.multiply(q9);
  }
  const q9 = Q();
  const REST = {
    armL: [V(1, 0, 0), V(0, -1, 0)], armR: [V(-1, 0, 0), V(0, 1, 0)], leg: [V(0, -1, 0), V(1, 0, 0)]
  };
  const line = V(), side = V(), mid = V(), d1 = V(), d2 = V(), hinge = V();
  // from: shoulder or hip, to: wrist or ankle (moved closer if out of reach), pole: where the elbow or knee points.
  function bend(from, to, pole, l1, l2, rest, outUpper, outLower, outMid, outEnd) {
    line.subVectors(to, from);
    let d = line.length();
    if (d < 1e-5) { line.set(0, -1, 0); d = 1e-5; } else line.divideScalar(d);
    d = clamp(d, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.9985);
    side.copy(pole).addScaledVector(line, -pole.dot(line));
    if (side.lengthSq() < 1e-6) side.set(line.y, line.z, line.x).addScaledVector(line, -(line.y * line.x + line.z * line.y + line.x * line.z));
    side.normalize();
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c);
    mid.copy(from).addScaledVector(line, l1 * c).addScaledVector(side, l1 * s);
    outEnd.copy(from).addScaledVector(line, d);
    d1.subVectors(mid, from).normalize(); d2.subVectors(outEnd, mid).normalize();
    hinge.crossVectors(side, line).normalize();
    turnTo(outUpper, d1, hinge, rest[0], rest[1]);
    turnTo(outLower, d2, hinge, rest[0], rest[1]);
    outMid.copy(mid);
  }

  const euler = (q, p, i, k) => q.setFromEuler(e1.set(p[i] * k, p[i + 1] * k, p[i + 2] * k, 'YXZ'));

  // ---- The rig ----
  class Rig {
    constructor(player) {
      this.player = player;
      this.group = player.group;
      this.bones = player.bones;
      this.pose = pose();
      this.extra = { look: V(0, 1, 10), lookAmount: 0, reach: 0, reachL: V(), reachR: V(), palm: V(0, 0, 1), fingers: V(0, 1, 0), reachTurn: 1 };
      // Joint positions around the player's own origin, for collisions.
      this.at = {};
      for (const n of ['hips', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'palmL', 'palmR', 'thighL', 'thighR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR']) this.at[n] = V();
      this.q = { hips: Q(), spine: Q(), chest: Q(), neck: Q(), head: Q() };
    }

    set(name, q) { this.bones[INDEX[name]].quaternion.copy(q); }

    apply(p) {
      const q = this.q, at = this.at, x = this.extra;
      this.pose.set(p);
      const H = at.hips.set(p[AT.hip], p[AT.hip + 1], p[AT.hip + 2]);
      euler(q.hips, p, AT.hipRot, 1);
      const hips = this.bones[INDEX.hips];
      hips.position.copy(H); hips.quaternion.copy(q.hips);
      euler(tq1, p, AT.spine, 1); this.set('spine', tq1); q.spine.copy(q.hips).multiply(tq1);
      euler(tq2, p, AT.chest, 1); this.set('chest', tq2); q.chest.copy(q.spine).multiply(tq2);
      t1.copy(OFF.spine).applyQuaternion(q.hips).add(H);
      const C = at.chest.copy(OFF.chest).applyQuaternion(q.spine).add(t1);
      const N = at.neck.copy(OFF.neck).applyQuaternion(q.chest).add(C);

      // Head: the pose, or watching something (usually the ball).
      let hx = p[AT.head], hy = p[AT.head + 1], hz = p[AT.head + 2];
      if (x.lookAmount > 0.001) {
        t2.copy(x.look).sub(N).applyQuaternion(tq1.copy(q.chest).invert());
        const flat = Math.hypot(t2.x, t2.z);
        const yaw = clamp(Math.atan2(t2.x, t2.z), -1.25, 1.25), pitch = clamp(-Math.atan2(t2.y - 0.15, flat), -0.9, 0.8);
        hx += (pitch - hx) * x.lookAmount; hy += (yaw - hy) * x.lookAmount; hz *= 1 - x.lookAmount;
      }
      tq1.setFromEuler(e1.set(hx * 0.45, hy * 0.45, hz * 0.45, 'YXZ')); this.set('neck', tq1); q.neck.copy(q.chest).multiply(tq1);
      tq1.setFromEuler(e1.set(hx * 0.55, hy * 0.55, hz * 0.55, 'YXZ')); this.set('head', tq1); q.head.copy(q.neck).multiply(tq1);
      at.head.copy(OFF.head).applyQuaternion(q.neck).add(N);
      t2.set(0, 0.10, 0.01).applyQuaternion(q.head); at.head.add(t2);

      this.arm('L', 1, p, AT.lh, AT.le, AT.lhRot, p[AT.grip], C);
      this.arm('R', -1, p, AT.rh, AT.re, AT.rhRot, p[AT.grip + 1], C);
      this.leg('L', p, AT.lf, AT.lfRot, AT.lk, H);
      this.leg('R', p, AT.rf, AT.rfRot, AT.rk, H);
    }

    arm(S, s, p, ih, ie, ir, grip, C) {
      const q = this.q, at = this.at, x = this.extra;
      // Shoulder lifts when the hand goes up.
      let up = p[ih + 1];
      if (x.reach > 0) {
        t3.copy(S === 'L' ? x.reachL : x.reachR).sub(C).applyQuaternion(tq3.copy(q.chest).invert());
        up += (clamp((t3.y - 0.15) / 0.6, -1, 1) - up) * x.reach;
      }
      const lift = clamp(up, -0.2, 1) * 0.42;
      tq1.setFromEuler(e1.set(0, 0, s * lift)); this.set('clav' + S, tq1);
      const qc = tq2.copy(q.chest).multiply(tq1);
      t1.copy(OFF['clav' + S]).applyQuaternion(q.chest).add(C);
      const from = (S === 'L' ? at.shoulderL : at.shoulderR).copy(OFF['arm' + S]).applyQuaternion(qc).add(t1);
      // Wanted wrist position: from the pose, or reaching for a point.
      t2.set(p[ih] * s, p[ih + 1], p[ih + 2]).multiplyScalar(ARM).applyQuaternion(q.chest).add(from);
      const pole = t4.set(p[ie] * s, p[ie + 1], p[ie + 2]).applyQuaternion(q.chest);
      if (x.reach > 0) {
        const target = S === 'L' ? x.reachL : x.reachR;
        // The wrist stops a palm's length short of the ball.
        t3.subVectors(target, from); const far = t3.length() || 1; t3.multiplyScalar(Math.max(0.05, far - 0.085) / far).add(from);
        t2.lerp(t3, x.reach);
        t5.set(s * 0.55, -0.25, -0.75).applyQuaternion(q.chest); pole.lerp(t5, x.reach);
      }
      const elbow = S === 'L' ? at.elbowL : at.elbowR, wrist = S === 'L' ? at.wristL : at.wristR;
      bend(from, t2, pole.normalize(), UPPER, FORE, REST['arm' + S], qu, ql, elbow, wrist);
      this.set('arm' + S, tq3.copy(qc).invert().multiply(qu));
      this.set('fore' + S, tq3.copy(qu).invert().multiply(ql));
      euler(tq4, p, ir, 1);
      qh.copy(ql).multiply(tq4);
      if (x.reach > 0) {
        // Palms towards the ball, fingers along the arm.
        t3.subVectors(wrist, elbow).normalize().lerp(x.fingers, 0.35).normalize();
        t4.copy(x.palm).addScaledVector(t3, -x.palm.dot(t3)).normalize();
        t5.copy(t3).multiplyScalar(s); t6.copy(t4).negate(); t7.crossVectors(t5, t6);
        m4.makeBasis(t5, t6, t7); tq5.setFromRotationMatrix(m4);
        qh.slerp(tq5, x.reach * x.reachTurn);
      }
      this.set('hand' + S, tq3.copy(ql).invert().multiply(qh));
      this.set('fing' + S, tq4.setFromEuler(e1.set(0, 0, -s * grip * 1.9)));
      (S === 'L' ? at.palmL : at.palmR).set(s * 0.10, 0, 0).applyQuaternion(qh).add(wrist);
    }

    leg(S, p, f, r, k, H) {
      const q = this.q, at = this.at, air = p[AT.air];
      const from = (S === 'L' ? at.thighL : at.thighR).copy(OFF['thigh' + S]).applyQuaternion(q.hips).add(H);
      t2.set(p[f], p[f + 1], p[f + 2]);
      const pole = t4.set(p[k], p[k + 1], p[k + 2]);
      euler(tq1, p, r, 1);
      if (air > 0) {                                   // in flight the legs belong to the body, not the ground
        t3.copy(t2).applyQuaternion(q.hips).add(H); t2.lerp(t3, air);
        t3.copy(pole).applyQuaternion(q.hips); pole.lerp(t3, air);
        tq2.copy(q.hips).multiply(tq1); tq1.slerp(tq2, air);
      } else {
        t3.set(0, 0, 0);
      }
      const knee = S === 'L' ? at.kneeL : at.kneeR, ankle = S === 'L' ? at.ankleL : at.ankleR;
      bend(from, t2, pole.normalize(), THIGH, SHIN, REST.leg, qu, ql, knee, ankle);
      this.set('thigh' + S, tq3.copy(q.hips).invert().multiply(qu));
      this.set('shin' + S, tq3.copy(qu).invert().multiply(ql));
      this.set('foot' + S, tq3.copy(ql).invert().multiply(tq1));
      // Toes stay flat while the heel lifts.
      const heel = clamp(p[r], 0, 0.9) * (1 - air) * (p[f + 1] < 0.2 ? 1 : 0);
      this.set('toe' + S, tq4.setFromEuler(e1.set(-heel, 0, 0)));
      (S === 'L' ? at.toeL : at.toeR).set(0, -0.05, 0.15).applyQuaternion(tq1).add(ankle);
    }
  }
  const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), t7 = V();
  const tq1 = Q(), tq2 = Q(), tq3 = Q(), tq4 = Q(), tq5 = Q(), qu = Q(), ql = Q(), qh = Q();

  PS.rig = { Rig, pose, mix, mirror, track, AT, SIZE, ARM };
})(typeof window === 'undefined' ? globalThis : window);
