// How the ball moves: gravity, air drag, swerve from spin, the ground, the posts and the net.
// There is no drawing in here, so all of it can be tested in Node.
(function (root) {
  const PS = root.PS = root.PS || {};
  const GOAL = PS.GOAL, R = PS.BALL.r, PITCH = PS.PITCH;

  const G = 9.81;
  const DRAG = 0.0112;      // air drag for a football, per metre
  const SWERVE = 0.0042;    // sideways push from spin
  const STEP = 1 / 240;     // the ball always moves in steps of this many seconds

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function newBall(x, y, z) {
    return {
      x, y, z, vx: 0, vy: 0, vz: 0,
      sx: 0, sy: 0, sz: 0,        // spin, radians per second
      grass: 1,                   // how much the grass slows it down
      inside: false,              // between the posts and past the line
      goal: false,
      asleep: true
    };
  }

  // One step through the air. Used by the game and by the aim solver, so a solved
  // shot lands exactly where it was aimed.
  function fly(b, h) {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), d = DRAG * v;
    const ax = -d * b.vx + SWERVE * (b.sy * b.vz - b.sz * b.vy);
    const ay = -G - d * b.vy + SWERVE * (b.sz * b.vx - b.sx * b.vz);
    const az = -d * b.vz + SWERVE * (b.sx * b.vy - b.sy * b.vx);
    b.vx += ax * h; b.vy += ay * h; b.vz += az * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  }

  // Where and when the ball crosses the plane z = plane, with nothing in its way.
  // With ground = true it may bounce on the grass first.
  function crossing(ball, plane, ground) {
    const b = Object.assign({}, ball);
    let t = 0, px = b.x, py = b.y, pz = b.z;
    for (let i = 0; i < 1500; i++) {
      px = b.x; py = b.y; pz = b.z;
      fly(b, STEP);
      if (ground) hitGround(b, null);
      t += STEP;
      if (b.z <= plane) {
        const k = (pz - plane) / Math.max(1e-9, pz - b.z);
        return { x: px + (b.x - px) * k, y: py + (b.y - py) * k, t: t - STEP * (1 - k) };
      }
      if (b.vz > -0.4) break;
    }
    return null;
  }

  // The slowest kick that can still reach a goal this far away.
  function slowest(distance) { return Math.sqrt(G * distance * 1.45) + 1.5; }

  // Find the kick that sends the ball from one point to another at a given speed and spin.
  function solve(from, to, speed, spin) {
    const far = from.z - to.z;
    speed = Math.max(speed, slowest(far));
    let aimX = to.x, aimY = to.y, best = null, bestMiss = Infinity;
    for (let i = 0; i < 24; i++) {
      const dx = aimX - from.x, dy = aimY - from.y, dz = to.z - from.z;
      const k = speed / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const b = newBall(from.x, from.y, from.z);
      b.vx = dx * k; b.vy = dy * k; b.vz = dz * k;
      b.sx = spin.x; b.sy = spin.y; b.sz = spin.z;
      const hit = crossing(b, to.z, false);
      if (!hit) { aimY += far * 0.06; continue; }
      const ex = to.x - hit.x, ey = to.y - hit.y, miss = Math.hypot(ex, ey);
      if (miss < bestMiss) { bestMiss = miss; best = { vx: b.vx, vy: b.vy, vz: b.vz, time: hit.t, speed }; }
      if (miss < 0.004) break;
      aimX += ex * 0.95; aimY += ey * 0.95;
    }
    return best;
  }

  function hitGround(b, events) {
    if (b.y >= R || b.vy >= 0) { if (b.y < R) b.y = R; return; }
    b.y = R;
    const fall = -b.vy;
    if (fall > 0.55) {
      b.vy = fall * 0.56;
      b.vx *= 0.86; b.vz *= 0.86;
      b.sy *= 0.6;
      if (events) events.push({ type: 'bounce', power: fall });
    } else {
      b.vy = 0;
    }
    // Rolling: the spin follows the movement along the grass.
    b.sx = b.vz / R; b.sz = -b.vx / R;
  }

  function rollingDrag(b, h) {
    if (b.y > R + 0.004 || Math.abs(b.vy) > 0.05) return;
    const v = Math.hypot(b.vx, b.vz);
    if (v < 1e-4) return;
    const slower = Math.max(0, v - (2.1 + v * 0.32) * b.grass * h) / v;
    b.vx *= slower; b.vz *= slower;
  }

  function bouncePole(b, dx, dy, dz, reach, events, type) {
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= reach * reach || d2 < 1e-9) return false;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
    const push = reach - d;
    b.x += nx * push; b.y += ny * push; b.z += nz * push;
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (vn < 0) {
      const k = -(1 + 0.62) * vn;
      b.vx += nx * k; b.vy += ny * k; b.vz += nz * k;
      b.sx *= 0.4; b.sy *= 0.4; b.sz *= 0.4;
      if (events) events.push({ type, power: -vn });
    }
    return true;
  }

  function hitFrame(b, events) {
    if (b.z > 0.6 || b.z < -0.6) return;
    const reach = R + GOAL.post, px = GOAL.half + GOAL.post, by = GOAL.height + GOAL.post;
    if (b.y < by + GOAL.post) {
      for (const s of [-1, 1]) bouncePole(b, b.x - s * px, 0, b.z, reach, events, 'post');
    }
    if (Math.abs(b.x) < px + GOAL.post) bouncePole(b, 0, b.y - by, b.z, reach, events, 'bar');
  }

  // Depth of the net behind the line at height y.
  function netDepth(y) {
    const k = clamp(y / GOAL.height, 0, 1);
    return GOAL.depthBottom + (GOAL.depthTop - GOAL.depthBottom) * k;
  }

  // The back panel leans, so its inward normal has a small downward part.
  const LEAN = GOAL.depthBottom - GOAL.depthTop, LEAN_L = Math.hypot(LEAN, GOAL.height);
  const BACK_NY = -LEAN / LEAN_L, BACK_NZ = GOAL.height / LEAN_L;

  // A net panel gives, soaks up the speed and drops the ball. depth = how far in the ball is.
  function catchNet(b, nx, ny, nz, depth, h, events, panel) {
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (vn < -2 && events && !b.netted) { events.push({ type: 'net', power: -vn, panel }); b.netted = true; }
    let a = 0;
    if (vn < 0) a = 1150 * depth - 13 * vn;
    else if (vn < 1.1) a = 60 * depth;
    b.vx += nx * a * h; b.vy += ny * a * h; b.vz += nz * a * h;
    const drag = Math.exp(-5 * h);
    b.vx *= drag; b.vy *= drag; b.vz *= drag;
    b.sx *= drag; b.sy *= drag; b.sz *= drag;
  }

  function hitNet(b, h, events) {
    const H = GOAL.height, W = GOAL.half;
    if (b.inside) {
      const back = (b.y - H) * BACK_NY + (b.z + GOAL.depthTop) * BACK_NZ - R;
      if (back < 0) catchNet(b, 0, BACK_NY, BACK_NZ, -back, h, events, 'back');
      if (b.z < -0.2) {
        for (const s of [-1, 1]) {
          const side = W - s * b.x - R;
          if (side < 0) catchNet(b, -s, 0, 0, -side, h, events, 'side');
        }
        const top = H - b.y - R;
        if (top < 0) catchNet(b, 0, -1, 0, -top, h, events, 'top');
      }
      return;
    }
    // From the outside: the side netting and the roof.
    if (b.z < -0.12 && b.z > -netDepth(b.y) - R && b.y < H + R) {
      for (const s of [-1, 1]) {
        const out = s * b.x - W - R;
        if (out < 0 && out > -0.7) catchNet(b, s, 0, 0, -out, h, events, 'side');
      }
    }
    if (Math.abs(b.x) < W && b.z < -0.12 && b.z > -GOAL.depthTop - R && b.y > H - 0.5 && b.y < H + R) {
      catchNet(b, 0, 1, -0.05, H + R - b.y, h, events, 'top');
      b.vz -= 2 * h;
    }
  }

  // Boards and seats behind each goal and along the sides.
  function hitSurroundings(b, events) {
    const near = -PITCH.boards, far = PITCH.length + PITCH.boards, side = PITCH.halfWidth + 5;
    if (b.y < PITCH.boardHeight + R) {
      if (b.z < near + R && b.z > near - 0.6 && b.vz < 0) { b.z = near + R; b.vz *= -0.42; b.vx *= 0.7; if (events) events.push({ type: 'board', power: 5 }); }
      if (b.z > far - R && b.vz > 0) { b.z = far - R; b.vz *= -0.42; }
    }
    if (Math.abs(b.x) > side - R) { b.x = clamp(b.x, -side + R, side - R); b.vx *= -0.4; }
    const behind = -PITCH.standStart - b.z;
    if (behind > 0) {
      const seat = 1.1 + behind * PITCH.standSlope;
      if (b.y < seat + R) {
        b.y = seat + R;
        if (events && Math.hypot(b.vx, b.vy, b.vz) > 4) events.push({ type: 'crowd', power: 4 });
        b.vx *= 0.35; b.vy = Math.abs(b.vy) * 0.25; b.vz = Math.abs(b.vz) * 0.22 + 0.6;
      }
    }
  }

  // Move the ball by one step, with everything it can hit except the players.
  function step(b, h, events) {
    if (b.asleep) return;
    const pz = b.z;
    fly(b, h);
    hitFrame(b, events);
    if (!b.inside && pz >= 0 && b.z < 0 && Math.abs(b.x) < GOAL.half && b.y < GOAL.height) b.inside = true;
    if (b.inside && b.z > 0.02) b.inside = false;
    if (b.inside && !b.goal && b.z < -R) { b.goal = true; if (events) events.push({ type: 'goal' }); }
    if (b.z < 0.2) hitNet(b, h, events);
    hitGround(b, events);
    rollingDrag(b, h);
    hitSurroundings(b, events);
  }

  // Will this ball, left alone from here, end up in the goal?
  function willScore(ball) {
    const b = Object.assign({}, ball, { goal: false, asleep: false });
    for (let i = 0; i < 720; i++) { step(b, STEP * 2, null); if (b.goal) return true; }
    return false;
  }

  const speedOf = b => Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);

  PS.physics = { G, STEP, newBall, fly, step, solve, slowest, crossing, netDepth, willScore, speedOf };
})(typeof window === 'undefined' ? globalThis : window);
