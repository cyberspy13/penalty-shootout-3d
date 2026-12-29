// Turns swipes into dives and shots. No drawing in here.
(function (root) {
  const PS = root.PS = root.PS || {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // The furthest a dive can be sent, measured from the middle of the goal.
  const DIVE = { side: 3.45, middle: 1.0, top: 2.3, bottom: 0.18 };

  // Measure a finger path: [{x, y, t}] in pixels and milliseconds.
  // size is the shorter side of the screen, so phones and monitors feel the same.
  function readSwipe(points, size) {
    if (points.length < 2) return null;
    // Holding still before the swipe must not count as a slow swipe.
    let first = 0;
    const a0 = points[0];
    while (first < points.length - 2 && Math.hypot(points[first + 1].x - a0.x, points[first + 1].y - a0.y) < 4) first++;
    const a = points[first], z = points[points.length - 1];
    const dx = z.x - a.x, dy = z.y - a.y, chord = Math.hypot(dx, dy);
    let length = 0, bow = 0;
    for (let i = first + 1; i < points.length; i++) {
      const p = points[i], q = points[i - 1];
      length += Math.hypot(p.x - q.x, p.y - q.y);
      if (chord > 1) {
        // Distance from the straight line, positive on the right-hand side of an upward swipe.
        const off = ((p.x - a.x) * -dy + (p.y - a.y) * dx) / chord;
        if (Math.abs(off) > Math.abs(bow)) bow = off;
      }
    }
    const seconds = Math.max(0.03, (z.t - a.t) / 1000);
    const pace = length / size / seconds;
    const bent = chord > 1 ? bow / chord : 0;
    return {
      dx, dy, chord, length, seconds, pace,
      share: chord / size,
      power: clamp((pace - 0.7) / 4.5, 0, 1),      // an ordinary flick is 50 to 90%; only a really fast one is flat out
      bend: Math.sign(bent) * clamp((Math.abs(bent) - 0.045) / 0.2, 0, 1)
    };
  }

  // Goalkeeper: the swipe gives the direction. ball: where the ball is going, {right, y}, once it has been kicked;
  // then the goalkeeper judges how far to go, like anyone who can see it. Without it, a quick flick is a full dive.
  // Returns metres to the right on screen, and the height of the gloves.
  function diveFromSwipe(dx, dy, size, pace, ball) {
    const l = Math.hypot(dx, dy); if (l < size * 0.03) return null;
    const c = dx / l, s = -dy / l;
    // Diagonal swipes go all the way into the corners.
    const right = Math.sign(c) * Math.min(1, Math.abs(c) * 1.42) * DIVE.side;
    const up = Math.min(1, Math.abs(s) * 1.9) * (s >= 0 ? DIVE.top - DIVE.middle : DIVE.bottom - DIVE.middle);
    let far = clamp(Math.max(l / (size * 0.2), (pace || 0) / 1.6), 0.45, 1);
    if (ball) { const k = (ball.right * right + (ball.y - DIVE.middle) * up) / (right * right + up * up); if (k > 0.2) far = clamp(k, 0.3, 1); }
    return { right: right * far, y: DIVE.middle + up * far };
  }

  // Keep a tapped or keyed target within what a goalkeeper can reach.
  function diveTo(right, y) {
    return { right: clamp(right, -DIVE.side, DIVE.side), y: clamp(y, DIVE.bottom, DIVE.top) };
  }

  // Taker: how hard a kick is, in metres per second.
  function kickSpeed(power, distance) {
    const far = clamp((distance - 11) / 24, -0.2, 1);
    const kmh = (62 + far * 14) + power * (52 + far * 8);
    return kmh / 3.6;
  }

  // Taker: the ball leaves on the side the finger bowed out to, and swerves back.
  function kickSpin(bend, power) {
    return { x: 0, y: bend * (55 + 30 * (1 - Math.abs(power - 0.6))), z: 0 };
  }

  // Hitting it flat out costs accuracy. Returns the spread in metres.
  function kickSpread(power, distance) {
    const over = clamp((power - 0.72) / 0.28, 0, 1);
    return over * over * 0.32 * Math.pow(distance / 11, 0.6);
  }

  PS.aim = { DIVE, readSwipe, diveFromSwipe, diveTo, kickSpeed, kickSpin, kickSpread };
})(typeof window === 'undefined' ? globalThis : window);
