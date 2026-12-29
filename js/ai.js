// What the computer decides: where to shoot, and which way to dive.
// "rnd" is any function that returns 0 to 1, so tests can replay the same choices.
(function (root) {
  const PS = root.PS = root.PS || {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const between = (rnd, a, b) => a + (b - a) * rnd();

  // Bell-shaped random number, cut off so nothing silly happens.
  function bell(rnd, spread) {
    const u = Math.max(1e-6, rnd()), v = rnd();
    return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(6.28318 * v), -2.4, 2.4) * spread;
  }

  // ---- The AI as penalty taker ----

  // last = sides of the previous shots, newest at the end (-1, 0, 1).
  function planShot(level, distance, rnd, last) {
    const L = PS.LEVELS[level], far = clamp((distance - 11) / 24, 0, 1);
    let side = rnd() < 0.5 ? -1 : 1;
    const n = last ? last.length : 0;
    if (n >= 2 && last[n - 1] === side && last[n - 2] === side) side = -side;

    const pick = rnd();
    let x, y, zone;
    if (pick < 0.44) { zone = 'low'; x = side * (lerp(1.9, 3.2, L.corner) + between(rnd, -0.3, 0.12)); y = between(rnd, 0.16, 0.5); }
    else if (pick < 0.67) { zone = 'mid'; x = side * (lerp(1.7, 3.15, L.corner) + between(rnd, -0.4, 0.12)); y = between(rnd, 0.65, 1.4); }
    else if (pick < 0.87) { zone = 'top'; x = side * (lerp(1.5, 3.05, L.corner) + between(rnd, -0.4, 0.12)); y = between(rnd, 1.6, 2.1); }
    else { zone = 'centre'; x = between(rnd, -0.6, 0.6); y = between(rnd, 0.3, 1.8); side = 0; }

    let wayward = false;
    if (rnd() < L.wayward * (1 + far)) {
      wayward = true;
      const s = side || (rnd() < 0.5 ? -1 : 1);
      const how = rnd();
      if (how < 0.4) { x = s * (PS.GOAL.half + PS.GOAL.post); y = between(rnd, 0.3, 1.9); }          // smack on the post
      else if (how < 0.7) { x = s * between(rnd, 4.1, 4.9); y = between(rnd, 0.3, 1.6); }             // wide
      else { x = s * between(rnd, 0.6, 2.8); y = between(rnd, 2.85, 3.6); }                           // over the bar
    }

    const pace = { easy: [70, 86], medium: [80, 100], hard: [90, 114] }[level];
    const speed = (between(rnd, pace[0], pace[1]) + far * 14) / 3.6;
    const swerve = between(rnd, -1, 1) * lerp(16, 72, far) * { easy: 0.6, medium: 1, hard: 1.2 }[level];
    return { x, y, zone, side: Math.sign(x) * (zone === 'centre' ? 0 : 1), wayward, speed, spin: { x: 0, y: swerve, z: 0 } };
  }

  // You dived before the kick: the AI may see it and go the other way.
  function punishEarlyDive(plan, level, diveX, rnd) {
    if (Math.abs(diveX) < 0.8 || rnd() > PS.LEVELS[level].switchSide) return plan;
    const x = -Math.sign(diveX) * between(rnd, 1.4, 2.7);
    return Object.assign({}, plan, { x, y: between(rnd, 0.25, 1.2), side: Math.sign(x), zone: 'low', wayward: false });
  }

  // ---- The AI as goalkeeper ----

  // From the penalty spot there is no time to wait and see, so keepers gamble.
  // With time to spare they watch the ball first. late: how many seconds too late they would be.
  function gambleChance(late) { return clamp(0.5 + late * 3, 0.04, 0.92); }

  // target = where the ball will cross the line: {x, y, t}. swerve = side spin.
  // Returns when to go (seconds after the kick) and where the gloves should be.
  function planSave(level, distance, target, swerve, late, rnd) {
    const L = PS.LEVELS[level], side = Math.sign(target.x) || 1, central = Math.abs(target.x) < 0.95;
    if (rnd() < gambleChance(late)) {
      const right = rnd() < (central ? L.aiRead * 0.62 : L.aiRead);
      // From close by they leave a little sooner, or they would never get there.
      const start = between(rnd, -0.10, 0.03) - 0.09 * clamp((11 - distance) / 5, 0, 1);
      if (right) {
        return { gamble: true, right: true, start,
          x: target.x + bell(rnd, L.aiError * 0.85), y: clamp(target.y + bell(rnd, L.aiError * 0.95), 0.18, 2.25) };
      }
      const other = central ? (rnd() < 0.5 ? -1 : 1) : -side;
      return { gamble: true, right: false, start, x: other * between(rnd, 2.1, 3.2), y: between(rnd, 0.25, 1.5) };
    }
    // Long shots and swerving ones are harder to judge.
    const confusion = L.aiError * (0.62 + 0.55 * clamp((distance - 11) / 24, 0, 1)) * (0.7 + 0.8 * Math.min(1, Math.abs(swerve) / 70));
    return {
      gamble: false, right: true,
      start: Math.max(0.12, L.aiReaction + bell(rnd, 0.035)),
      x: target.x + bell(rnd, confusion), y: clamp(target.y + bell(rnd, confusion * 0.8), 0.18, 2.3)
    };
  }

  PS.ai = { planShot, punishEarlyDive, planSave, gambleChance, bell };
})(typeof window === 'undefined' ? globalThis : window);
