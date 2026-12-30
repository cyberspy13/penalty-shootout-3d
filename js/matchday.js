// A match on screen: both teams, your controls, the cameras, the radar, the sounds and the scoreboard.
// The rules are in match.js and the computer's players in tactics.js.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE, M = PS.match, K = PS.MATCH, LEN = PS.PITCH.length, HALF = PS.PITCH.halfWidth, R = PS.BALL.r;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, hyp = Math.hypot, V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0);
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const LIME = '#d4f01e', RAD = Math.PI / 180;

  // Made-up faces, eleven for each team: skin, hair, hairstyle and boots.
  const LOOKS = [
    [['#d9a07a', '#1a1310', 'short', '#f4f7ff'], ['#8a5a3c', '#17110d', 'fade', '#ffd23b'], ['#e8b48f', '#6b4423', 'swept', '#1d2333'], ['#f0c6a4', '#c79a55', 'short', '#ff7a1a'], ['#5c3a27', '#0e0b0a', 'fade', '#f4f7ff'], ['#c98f68', '#1a1310', 'short', '#29d3ff'], ['#e0ab86', '#3a2317', 'swept', '#7dff5a'], ['#8a5a3c', '#0e0b0a', 'afro', '#f4f7ff'], ['#6b4630', '#0e0b0a', 'short', '#ff4f8b'], ['#c98f68', '#2a1a12', 'short', '#ffd23b'], ['#d9a07a', '#17110d', 'fade', '#29d3ff']],
    [['#e8b48f', '#2a1a12', 'swept', '#1d2333'], ['#5c3a27', '#0e0b0a', 'short', '#ff7a1a'], ['#f0c6a4', '#8a5a2c', 'short', '#f4f7ff'], ['#8a5a3c', '#17110d', 'fade', '#29d3ff'], ['#d9a07a', '#1a1310', 'swept', '#ffd23b'], ['#6b4630', '#0e0b0a', 'afro', '#7dff5a'], ['#e0ab86', '#b06a2c', 'swept', '#f4f7ff'], ['#c98f68', '#17110d', 'short', '#ff4f8b'], ['#5c3a27', '#0e0b0a', 'fade', '#29d3ff'], ['#e8b48f', '#2a1a12', 'short', '#ffd23b'], ['#8a5a3c', '#0e0b0a', 'short', '#f4f7ff']]
  ];
  const BOARDS = club => [
    { back: '#0b2347', draw: (g, x, y, w) => PS.badges.sponsor(g, 'etihad', x, y - 5, w * 0.40, '#ffffff', '#0b2347') }, { back: '#0a4fd6', ink: '#ffffff', text: 'TeamViewer' },
    { back: club.colour, ink: club.ink, text: club.name.toUpperCase() }, { back: '#101114', ink: '#ffffff', text: 'PUMA' }, { back: '#f4f5f2', ink: '#101114', text: 'adidas' }, { back: '#a5121e', ink: '#ffffff', text: 'TeamViewer' }
  ];

  // on: { menu(), over(result) }
  function create(world, U, settings, on) {
    const { scene, stadium, ball, goal, banner, confetti, target, camera, refBody } = world, A = PS.audio, high = world.level === 'high', touch = matchMedia('(pointer: coarse)').matches;
    const NEAR = high ? 1.45 : world.level === 'medium' ? 1.7 : 2.2, FAR = high ? 2.7 : 3.2, CLOSE = high ? 21 : world.level === 'medium' ? 15 : 11;
    const set = new T.Group(); set.visible = false; scene.add(set);
    const squads = [[], []], clubs = [null, null]; let other = null, m = null, rate = 1, wiped = 0, cutTo = '', intro = 0, paused = true, over = false, told = null, cheered = 0;

    // ---------------------------------------------------------------- Marks on the grass and over heads
    const flat = o => new T.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }, o));
    const hoop = (a, b, colour, opacity) => { const o = new T.Mesh(new T.RingGeometry(a, b, 56).rotateX(-Math.PI / 2), flat({ color: colour, opacity })); o.position.y = 0.02; o.renderOrder = 2; o.visible = false; set.add(o); return o; };
    const pointer = (size, colour) => { const o = new T.Mesh(new T.ConeGeometry(size, size * 1.5, 4).rotateX(Math.PI), flat({ color: colour, depthTest: false })); o.renderOrder = 6; o.visible = false; set.add(o); return o; };
    const ring = hoop(0.47, 0.57, LIME, 0.95), fuel = hoop(0.62, 0.70, '#ffffff', 0.85), mate = hoop(0.48, 0.55, '#ffffff', 0.85), drop = hoop(0.42, 0.50, '#ffffff', 0.8), above = pointer(0.17, LIME), mateAbove = pointer(0.11, '#ffffff');
    // A soft shadow under everybody.
    const soft = PS.ball.blob(1, 0.5), pools = new T.InstancedMesh(soft.geometry, soft.material, 23), lie = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2); pools.frustumCulled = false; pools.renderOrder = 1; set.add(pools);
    const mt = new T.Matrix4(), v1 = V(), v2 = V(), look = V(), frustum = new T.Frustum(), ballAround = new T.Sphere(V(), 1.7), trailTint = new T.Color('#fff');

    // ---------------------------------------------------------------- Getting ready
    // Makes what a match needs one piece at a time, so that the menu keeps moving. Returns false once everything is there.
    function build() {
      if (!other) { other = PS.goal.create(); other.group.position.z = LEN; other.group.rotation.y = Math.PI; set.add(other.group); return true; }
      const n = squads[0].length + squads[1].length; if (n >= 22) return false;
      const keeper = n < 2, body = PS.body.createPlayer({ keeper, coarse: NEAR, far: FAR }), rig = new PS.rig.Rig(body); body.group.visible = false; set.add(body.group);
      squads[n % 2].push({ body, rig, runner: new PS.runner.Runner(rig, keeper) }); return true;
    }
    function start() {
      while (build()) { /* the rest of both teams */ }
      clubs[0] = PS.CLUBS[settings.club]; clubs[1] = PS.CLUBS[settings.club === 'city' ? 'united' : 'city'];
      m = new M.Match({ level: settings.level, you: settings.position, runner: p => { const r = squads[p.team.id][p.slot].runner; r.act = null; r.pace = 0; return r; } });
      for (const p of m.players) {
        const c = clubs[p.team.id], [skin, hair, style, boots] = p.you ? [PS.YOU_SHOOTER.skin, PS.YOU_SHOOTER.hair, PS.YOU_SHOOTER.style, '#d4f01e'] : LOOKS[p.team.id][p.slot];
        squads[p.team.id][p.slot].body.dress(p.keeper ? c.keeper : c.kit, { name: p.you ? 'YOU' : '', number: p.role.number, skin, hair, style, boots });
      }
      rate = 1; wiped = 0; told = null; intro = 3.3; m.intro = 3.4; paused = over = false; pad.keeper = m.you.keeper; ref.x = 6; ref.z = LEN / 2 - 7; show(true); score(); stage(); go(true);
    }
    // Swaps the penalty scene for the match, or back.
    function show(yes) {
      set.visible = yes; world.setPenalties(!yes); refBody.group.visible = true; target.hide(); ball.trail.clear(); banner.clear(); confetti.clear(); pad.on(yes); A.tension(0);
      stadium.pitch.userData.u.uSpotOn.value = 0; U.match(yes);
      if (yes) { decor(clubs[0], clubs[1]); score(); }
    }
    // The crowd in the colours of two clubs and the sponsors on the boards, or everything as it is for penalties.
    let decorated = '';
    function decor(a, b) {
      const id = a ? a.name : ''; if (id === decorated) return; decorated = id;
      if (a) { stadium.dress(a.colour, b.colour); stadium.boards(BOARDS(a)); } else { stadium.dress(); stadium.boards(); }
    }

    // ---------------------------------------------------------------- Your controls
    const pad = PS.pad.create(world.renderer.domElement, U.pad, {
      touch() { A.start(); if (m && !paused && (m.phase === 'goal' && m.since > 1.6)) m.skip(); },
      press(name) { const p = m.you; if (paused) return; if (p.keeper && !p.holding && m.owner !== p) { if (name === 'shoot') keyDive(); return; } if (name === 'shoot' && role() === 'tackle') { if (m.press('tackle')) buzz(15); return; } if (name === 'pass') m.press('pass'); },
      release(name, power) { if (!paused && name === 'shoot' && role() !== 'tackle' && !(m.you.keeper && m.owner !== m.you)) m.press('shoot', Math.max(0.12, power)); },
      swipe: swiped, key(name, held) { if (diving > 0) keys = new Set(held); }, menu() { on.menu(); }
    });
    const buzz = p => { if (touch && navigator.vibrate) navigator.vibrate(p); };
    // What the second button does: shooting when your team has the ball, tackling when it does not.
    function role() { const o = m.owner; return o ? o.team === m.you.team ? 'shoot' : 'tackle' : m.side === m.you.team ? 'shoot' : 'tackle'; }
    function steer() { const d = m.you.team.dir; m.steer(-d * pad.x, d * pad.y, pad.sprint); }

    // ---- In goal: swipes and keys become dives ----
    const heading = () => { const a = m.meeting(m.you); return a ? { a, h: { right: -a.x, y: a.y } } : { a: null, h: null }; };
    const mayDive = () => { const p = m.you; return p.keeper && !paused && m.phase === 'play' && !p.holding && m.owner !== p && !(m.owner && m.owner.team === p.team) && Math.abs(m.ball.z - M.goalOf(p.team)) < 34; };
    function swiped(dx, dy, pace) {
      const p = m.you; if (!mayDive() && !(p.act && p.act.type === 'dive')) return; const { a, h } = heading(), d = PS.aim.diveFromSwipe(dx, dy, Math.min(innerWidth, innerHeight), pace, h); if (!d) return; diveTo(d, a);
    }
    function diveTo(d, a) {
      const p = m.you, left = a ? a.t : 0.3 * rate; if (p.act && p.act.type === 'dive') { if (p.runner.diver.state === 'dive' && p.runner.diver.t < 0.16 * rate) p.duel.steer(-d.right, d.y, left); return; }
      if (mayDive()) m.dive(p, -d.right, d.y, rate, left);
    }
    // Space with the arrow keys; a moment to press both.
    let diving = 0, keys = new Set();
    function keyDive() { if (mayDive() && !(diving > 0)) { diving = 0.05; keys = new Set(pad.held); } }
    function keyDiveNow() {
      const h = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0), v = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0), { a, h: to } = heading();
      // Without an arrow you go for the ball.
      diveTo(h || v || !to ? { right: h * 2.95, y: v > 0 ? (h ? 1.9 : 2.2) : v < 0 ? 0.3 : PS.aim.DIVE.middle } : { right: clamp(to.right, -3, 3), y: clamp(to.y, 0.2, 2.2) }, a);
    }

    // ---------------------------------------------------------------- Cameras
    const aspect = () => innerWidth / innerHeight;
    // Behind the play, looking the way your team attacks, with you and the ball in the picture.
    function follow() {
      const p = m.you, b = m.at, d = p.team.dir, s = aspect(), tall = clamp((1.25 - s) / 0.7, 0, 1), a = d * p.z, c = d * b.z, fov = lerp(44, 58, tall), tv = Math.tan(fov * RAD / 2), th = tv * s;
      const rear = Math.max(Math.min(a, c), a - 24), front = Math.min(Math.max(a, c), a + 45), side = Math.abs(p.x - b.x);
      const back = clamp((side / 2 + 2.4) / th, lerp(14.5, 22, tall), lerp(25, 33, tall)), up = lerp(8.6, 16, tall) + (back - lerp(14.5, 22, tall)) * 0.42 + (front - rear) * 0.07, room = Math.max(1, th * back - 1.8);
      const x = clamp(clamp((p.x + b.x) / 2, p.x - room, p.x + room), -HALF - 2, HALF + 2), along = Math.max(d > 0 ? -8.5 : -LEN - 8.5, rear - back), down = Math.atan(up / (rear - along)) - lerp(0.70, 0.30, tall) * fov * RAD / 2;
      return { at: V(x, up, d * along), look: V(x, up - Math.tan(down) * 10, d * (along + 10)), fov };
    }
    // Behind your own goal, like the penalties, turning a little towards the ball.
    function behind() {
      const p = m.you, b = m.at, d = p.team.dir, home = M.goalOf(p.team), away = Math.abs(b.z - home), bx = d * b.x, s = aspect(), v = PS.world.keeperView(clamp(hyp(b.x, away) * 0.9, 13, 30), s), px = d * p.x, turn = clamp((s - 0.55) / 0.8, 0.1, 1);
      v.at.x = clamp(px * 0.35 + bx * 0.10, -4, 4) * turn; v.look.x = v.at.x + clamp(bx * 0.16 * 16 / Math.max(16, away), -4.5, 4.5) * turn; if (d < 0) for (const q of [v.at, v.look]) { q.x = -q.x; q.z = LEN - q.z; } return v;
    }
    // In front of a player, moving along with them.
    function close(p, back, side, up, fov) {
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), at = V(clamp(p.x + s * back + c * side, -HALF - 4, HALF + 4), up, clamp(p.z + c * back - s * side, -6.2, LEN + 6.2)); return on.fit(a => ({ at, look: V(p.x, 1.12, p.z), fov: a < 1 ? fov * 1.45 : fov }));
    }
    function go(cut) {
      const t = m.since; let v, speed = 4, name = 'play';
      if (intro > 1.15) { name = 'intro'; v = close(m.you, 2.9 + (3.3 - intro) * 0.25, 0.75, 1.42, 34); speed = 9; }
      else if (m.phase === 'goal' && t > 1.05 && m.scorer) { name = t < 3.6 ? 'run' : 'joy'; v = name === 'run' ? close(m.scorer, 5.2, 0.9, 1.5, 36) : close(m.scorer, 3.7, -0.9, 1.35, 36); speed = 7; }
      else if (m.phase === 'full' && t > 1.5) { name = 'end'; v = close(m.you, 3.8, 0.9, 1.4, 36); speed = 4; }
      else v = m.you.keeper ? behind() : follow();
      if (cut || (name !== cutTo && !(cutTo === 'intro' && name === 'play'))) world.cut(v); else world.go(v, name === 'play' ? intro > 0 ? 3.4 : 5 : speed); cutTo = name;
    }

    // ---------------------------------------------------------------- Everybody on the pitch
    const ref = { x: 6, z: LEN / 2 - 7, vx: 0, vz: 0, yaw: 0, act: null, alert: false, keeper: false }, refRunner = new PS.runner.Runner(world.refRig, false);
    function stage() { for (const p of m.players) { const s = squads[p.team.id][p.slot]; s.body.group.position.set(p.x, 0, p.z); s.body.group.rotation.y = p.yaw; } }
    function people(dt) {
      frustum.setFromProjectionMatrix(mt.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const star = cutTo === 'intro' && !m.you.keeper ? m.you : null;                  // looks into the camera
      // In a close-up nobody walks through the picture.
      const shown = cutTo === 'play' ? null : cutTo === 'intro' || cutTo === 'end' ? m.you : m.scorer, cx = camera.position.x, cz = camera.position.z, lx = shown ? shown.x - cx : 0, lz = shown ? shown.z - cz : 0, ll = lx * lx + lz * lz || 1;
      const blocks = q => { if (!shown || q === shown) return false; const k = clamp(((q.x - cx) * lx + (q.z - cz) * lz) / ll, 0, 0.85); return hyp(cx + lx * k - q.x, cz + lz * k - q.z) < 0.35 + 0.75 * k; };
      m.players.forEach((p, i) => {
        const { body } = squads[p.team.id][p.slot], g = body.group; ballAround.center.set(p.x, 0.95, p.z); const far = camera.position.distanceTo(ballAround.center), seen = frustum.intersectsSphere(ballAround) && !blocks(p); g.visible = seen;
        if (seen) { if (p === star) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), rx = camera.position.x - p.x, rz = camera.position.z - p.z; p.runner.update(dt, p, look.set(rx * c - rz * s, camera.position.y, rx * s + rz * c)); } else if (!p.keeper) m.body(p, dt); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; body.detail(far < CLOSE * 45 / camera.fov); body.caster.visible = hyp(p.x - focus.x, p.z - focus.z) < 25; }
        const h = p.runner.rig.at.hips, s = Math.sin(p.yaw), c = Math.cos(p.yaw), low = clamp(1.25 - h.y * 0.55, 0.4, 1.15); pools.setMatrixAt(i, mt.compose(v1.set(p.x + h.x * c + h.z * s, 0.013, p.z + h.z * c - h.x * s), lie, v2.setScalar(seen ? 0.78 * low + 0.16 : 0)));
      });
      referee(dt); refBody.group.visible = !blocks(ref); pools.setMatrixAt(22, mt.compose(v1.set(ref.x, 0.013, ref.z), lie, v2.setScalar(0.72))); pools.instanceMatrix.needsUpdate = true;
    }
    // The referee keeps up with the play, a few steps to the side.
    function referee(dt) {
      const b = m.at, x = clamp(b.x - Math.sign(b.x || 1) * 9, -26, 26), z = clamp(b.z + (b.z < LEN / 2 ? 7 : -7), 8, LEN - 8), dx = x - ref.x, dz = z - ref.z, d = hyp(dx, dz), v = d > 2 ? Math.min(6.4, d * 0.8) : 0, k = Math.min(1, dt * 3);
      ref.vx += ((d ? dx / d * v : 0) - ref.vx) * k; ref.vz += ((d ? dz / d * v : 0) - ref.vz) * k; ref.x += ref.vx * dt; ref.z += ref.vz * dt; const s = hyp(ref.vx, ref.vz), to = s > 1.2 ? Math.atan2(ref.vx, ref.vz) : Math.atan2(b.x - ref.x, b.z - ref.z); ref.yaw += clamp(M.angle(ref.yaw, to), -5 * dt, 5 * dt);
      const sin = Math.sin(ref.yaw), cos = Math.cos(ref.yaw), rx = b.x - ref.x, rz = b.z - ref.z; refRunner.update(dt, ref, look.set(rx * cos - rz * sin, b.y, rx * sin + rz * cos)); refBody.group.position.set(ref.x, 0, ref.z); refBody.group.rotation.y = ref.yaw;
    }

    let beat = 0;
    function marks(dt) {
      beat += dt; const p = m.you, live = m.phase === 'play' || m.phase === 'dead' || m.phase === 'ready', far = camera.position.distanceTo(v1.set(p.x, 1, p.z)), big = clamp(far / 17, 0.8, 1.9), show = live && !(intro > 1.15), calling = m.call && m.time - m.call < 0.9;
      const h = p.runner.rig.at.hips, x = p.x + h.x * Math.cos(p.yaw) + h.z * Math.sin(p.yaw), z = p.z + h.z * Math.cos(p.yaw) - h.x * Math.sin(p.yaw);
      ring.visible = fuel.visible = show && !(p.keeper && p.act); ring.position.set(x, 0.02, z); fuel.position.set(x, 0.021, z); ring.scale.setScalar(big * (calling ? 1.15 + 0.12 * Math.sin(beat * 22) : 1)); fuel.scale.setScalar(big);
      const power = pad.hold === 'shoot' && role() !== 'tackle' ? pad.charge() : -1; fuel.visible = fuel.visible && (power >= 0 || p.energy < 0.995) && !p.keeper;
      fuel.geometry.setDrawRange(0, 6 * Math.round(56 * (power >= 0 ? power : p.energy))); fuel.material.color.set(power >= 0 ? (power > 0.78 ? '#ff5a36' : LIME) : m.puffed ? '#ff5a36' : '#ffffff');
      above.visible = show; above.position.set(x, Math.max(1.5, h.y + 1.12) + 0.10 * big + Math.sin(beat * 4) * 0.04, z); above.rotation.y = beat * 1.6; above.scale.setScalar(big);
      // Who would get your pass.
      const q = show && m.owner === p ? m.receiver : null; mate.visible = mateAbove.visible = !!q; if (q) { const k = clamp(camera.position.distanceTo(v1.set(q.x, 1, q.z)) / 17, 0.8, 2.6); mate.position.set(q.x, 0.02, q.z); mate.scale.setScalar(k); mateAbove.position.set(q.x, 2.05 + 0.08 * k, q.z); mateAbove.scale.setScalar(k * 1.2); }
      // Where a high ball comes down, if it is anywhere near you.
      let land = null; if (m.phase === 'play' && !m.owner && m.at.y > 1.6 && !p.keeper) for (let i = 2; i < M.AHEAD; i++) if (m.path[i * 3 + 1] < 0.35) { land = i; break; }
      drop.visible = land !== null && hyp(m.path[land * 3] - p.x, m.path[land * 3 + 2] - p.z) < 22; if (drop.visible) { drop.position.set(m.path[land * 3], 0.02, m.path[land * 3 + 2]); drop.scale.setScalar(1 + clamp(land * M.EVERY, 0, 1.6) * 1.1); }
      ringOnGoal();
    }
    // In goal, on the levels that help you: where the shot is going.
    function ringOnGoal() {
      const p = m.you, L = PS.LEVELS[m.level], d = p.keeper && m.phase === 'play' && m.side !== p.team ? m.danger(p.team) : null; if (!d || !d.close || L.marker > 1) { target.hide(0.12); return; }
      const all = total.kick === m.kicks ? total.t : (total.kick = m.kicks, total.t = d.t); if (1 - d.t / all < L.marker) return;
      target.at(p.team.dir * d.x, d.y, '#ffffff', M.goalOf(p.team) + p.team.dir * 0.08); target.close(clamp(d.t / all, 0, 1), '#e8274b'); target.power(-1); target.path(null);
    }
    const total = { kick: -1, t: 1 };

    // ---------------------------------------------------------------- Radar and signs on the glass
    const radar = U.radar, pen = radar.getContext('2d'); let radarAt = 0;
    function drawRadar(dt) {
      radarAt -= dt; if (radarAt > 0) return; radarAt = 0.05; const w = radar.width, h = radar.height, d = m.you.team.dir, X = x => (0.5 - d * x / (HALF * 2) * 0.94) * w, Y = z => (d > 0 ? 1 - z / LEN : z / LEN) * h * 0.95 + h * 0.025, s = w / 68;
      pen.clearRect(0, 0, w, h); pen.strokeStyle = 'rgba(242,246,236,.75)'; pen.lineWidth = s * 0.9; pen.strokeRect(X(HALF * d), Y(d > 0 ? LEN : 0), Math.abs(X(HALF) - X(-HALF)), Math.abs(Y(0) - Y(LEN))); pen.beginPath(); pen.moveTo(X(HALF), Y(LEN / 2)); pen.lineTo(X(-HALF), Y(LEN / 2)); pen.stroke();
      for (const z of [0, LEN - 16.5]) pen.strokeRect(Math.min(X(20.16), X(-20.16)), Math.min(Y(z), Y(z + 16.5)), Math.abs(X(20.16) - X(-20.16)), Math.abs(Y(16.5) - Y(0)));
      const dot = (x, z, r, fill, edge) => { pen.beginPath(); pen.arc(X(x), Y(z), r * s, 0, 7); pen.fillStyle = fill; pen.fill(); if (edge) { pen.lineWidth = s * 1.1; pen.strokeStyle = edge; pen.stroke(); } };
      for (const p of m.players) if (!p.you) dot(p.x, p.z, 2.9, p.team.id ? DOTS[1] : DOTS[0]); dot(m.you.x, m.you.z, 3.5, LIME, '#12200f'); dot(m.at.x, m.at.z, 2.1, '#ffffff', '#12200f');
    }
    const DOTS = ['#fff', '#fff'];
    // An arrow at the edge when the ball is out of the picture.
    function ballWay() {
      v1.set(m.at.x, m.at.y, m.at.z).project(camera); const back = v1.z > 1, x = back ? -v1.x : v1.x, y = back ? -v1.y : v1.y, off = (back || Math.abs(x) > 0.97 || Math.abs(y) > 0.97) && m.phase !== 'goal' && m.phase !== 'full' && !(intro > 1.15); if (!off) { U.ballWay(null); return; }
      const k = 0.90 / Math.max(Math.abs(x), Math.abs(y), 1e-3); U.ballWay({ x: (clamp(x * k, -0.9, 0.9) + 1) / 2 * innerWidth, y: (1 - clamp(y * k, -0.72, 0.72)) / 2 * innerHeight, turn: Math.atan2(x * innerWidth, y * innerHeight) });
    }
    function score() {
      if (!m) return; const [a, b] = m.teams.map(t => t.score); DOTS[0] = clubs[0].colour; DOTS[1] = clubs[1] === PS.CLUBS.united ? '#ff4b55' : clubs[1].colour; U.versus(clubs, a, b, Math.floor(m.minute));
      stadium.screens.draw({ left: clubs[0].short.toUpperCase(), right: clubs[1].short.toUpperCase(), a, b, foot: `${Math.floor(m.minute)}'`, colours: clubs.map(c => c.colour) }); minute = Math.floor(m.minute);
    }
    let minute = -1;
    function buttons() {
      U.closeUp(cutTo !== 'play' || m.phase === 'half' || m.phase === 'full' || m.phase === 'goal');
      const p = m.you, mine = m.owner === p, ours = m.owner ? m.owner.team === p.team : m.side === p.team; let a, b;
      if (p.keeper) { const has = p.holding || mine; a = has ? 'Pass' : ''; b = has ? 'Kick long' : touch ? '' : 'Dive'; } else { a = mine ? 'Pass' : ours ? 'Call' : ''; b = role() === 'shoot' ? 'Shoot' : 'Tackle'; }
      const id = a + b; if (id !== told) { told = id; U.actions(a, b); } U.power(pad.hold === 'shoot' && b !== 'Tackle' && b !== 'Dive' ? pad.charge() : 0);
    }

    // ---------------------------------------------------------------- What happens, out loud
    const says = { 'throw-in': 'Throw-in', corner: 'Corner', 'goal kick': 'Goal kick' };
    function hear(events) {
      const near = clamp(1.25 - hyp(m.at.x - camera.position.x, m.at.z - camera.position.z) / 75, 0.25, 1);
      for (const e of events) {
        const you = e.by && e.by.you, t = e.type;
        if (t === 'kick') { A.kick(e.power * near); if (you) buzz(12); trailTint.set(e.power > 0.75 ? '#ffd9a0' : '#ffffff'); }
        else if (t === 'header') A.body(); else if (t === 'throw') A.bounce(3); else if (t === 'touch') A.touch(near); else if (t === 'tackle') { A.body(); if (you) { buzz(30); U.note('Won it!', 0.9); stadium.cheer('you', 0.35); } } else if (t === 'slide') A.slide(near);
        else if (t === 'post' || t === 'bar') { A.post(clamp(e.power / 22, 0.2, 1)); world.shake(0.5); if (m.phase === 'play') { A.groan(0.6); banner.show(t === 'bar' ? 'CROSSBAR!' : 'POST!', '#ffffff', '#6d7f75', 1.2); } }
        else if (t === 'net') { A.net(clamp(e.power / 24, 0.1, 1)); world.shake(0.2); } else if (t === 'bounce') { if (e.power > 1) A.bounce(e.power * near); } else if (t === 'board') A.thud(); else if (t === 'body') A.body();
        else if (t === 'glove' || t === 'catch') { if (!e.easy) A.glove(clamp((e.power || 8) / 24, 0.2, 1)); if (you) { world.shake(0.35); buzz(40); } }
        else if (t === 'save') { if (you) { banner.show(e.caught ? 'CAUGHT!' : 'SAVED!', LIME, '#6d8600', 1.3); A.cheer(0.6); stadium.cheer('you', 0.7); } else if (e.by.team.id) { A.groan(0.5); stadium.cheer('ai', 0.5); } else { A.cheer(0.4); stadium.cheer('you', 0.5); } }
        else if (t === 'miss') A.groan(e.by.team.id ? 0.3 : 0.7);
        else if (t === 'whistle') A.whistle(e.long);
        else if (t === 'out') { U.note(`${says[e.what]} to ${clubs[e.team.id].name}`, 1.5); if (e.what !== 'throw-in') A.whistle(); }
        else if (t === 'goal' && e.team) scored(e);
        else if (t === 'half') { banner.show('HALF-TIME', '#ffffff', '#6d7f75', 2.6); U.note('Teams change ends', 2.6); }
        else if (t === 'full') { banner.show('FULL TIME', '#ffffff', '#6d7f75', 2.8); const d = m.teams[0].score - m.teams[1].score; if (d > 0) { A.cheer(1); stadium.cheer('you', 1); } else if (d < 0) A.groan(0.8); }
        else if (t === 'cut') { ball.trail.clear(); cutTo = ''; stage(); go(true); }
        else if (t === 'ready') { score(); if (intro <= 0) A.tension(0.2); }
      }
    }
    function scored(e) {
      const c = clubs[e.team.id], ours = e.team.id === 0; banner.show(e.own ? 'OWN GOAL!' : 'GOAL!', c.colour, c.deep, 2.4); score(); stadium.screens.draw({ big: 'GOAL!', colour: c.colour }); A.tension(0);
      U.note(e.own ? '' : e.by.you ? e.helper ? `You scored! Number ${e.helper.role.number} set it up` : 'You scored!' : e.helper && e.helper.you ? 'You set it up!' : `Number ${e.by.role.number} scores for ${c.name}`, 3); if (e.by && e.by.you || e.helper && e.helper.you) buzz([30, 40, 60]);
      if (ours) { A.cheer(1); stadium.cheer('you', 1); v1.set(m.scorer.x, 0.1, m.scorer.z); cheered = 1.25; } else { A.groan(0.8); A.cheer(0.35); stadium.cheer('ai', 1); cheered = 0; }
    }

    // ---------------------------------------------------------------- Every frame
    const focus = { x: 0, z: 0 };
    function frame(dt) {
      if (!paused) {
        if (intro > 0) intro -= dt; rate = m.tempo(dt); steer(); if (diving > 0 && (diving -= dt) <= 0) keyDiveNow();
        hear(m.update(dt * rate)); if (cheered > 0 && (cheered -= dt) <= 0 && m.scorer) confetti.burst(v1.set(m.scorer.x, 0.1, m.scorer.z), [clubs[0].colour, '#ffffff', LIME, clubs[0].ink], 3);
        // The screen wipes over just before the players change places.
        const soon = m.cutAt - m.time; if (soon < 0.34 * rate && wiped !== m.cutAt && m.phase !== 'full') { wiped = m.cutAt; U.wipe(m.phase === 'goal' ? clubs[m.goals[m.goals.length - 1].team.id] : clubs[0]); }
        if (Math.floor(m.minute) !== minute && m.phase !== 'goal') score();
        const u = m.side ? M.up(m.side, m.at.z) : 0; if (m.phase === 'play') A.tension(smooth(0.68, 0.95, u) * 0.7);
        if (m.phase === 'full' && m.since > 4.2 && !over) { over = true; finish(); }
        tips();
      }
      go(false); focus.x = lerp(m.you.x, m.at.x, 0.4); focus.z = lerp(m.you.z, m.at.z, 0.4); if (m.phase === 'goal' && m.scorer) { focus.x = m.scorer.x; focus.z = m.scorer.z; }
      world.light(focus.x, focus.z, 25); world.update(dt); people(paused ? 0 : dt * rate); marks(dt);
      const b = m.ball, s = dt * rate; ball.place(m.at); if (!b.asleep) { const air = b.y > R + 0.05; ball.roll(air ? -b.vz * 0.7 : b.sx, b.sy, air ? b.vx * 0.7 : b.sz, s); } ball.trail.update(ball.mesh.position, !m.owner && !b.inside && PS.physics.speedOf(b) > 12, camera, trailTint);
      nets(s, b); drawRadar(dt); ballWay(); buttons();
    }
    const seen = {};
    function nets(dt, b) {
      const far = b.z > LEN / 2; goal.net.update(dt, far ? null : b); if (far) { seen.x = -b.x; seen.y = b.y; seen.z = LEN - b.z; seen.inside = b.inside; seen.asleep = b.asleep; } other.net.update(dt, far ? seen : null);
      other.net.uniforms.uNear.value = clamp((camera.position.z - LEN) / 2.5, 0, 1);
    }

    // A word of advice in your first matches.
    function tips() {
      const n = settings.learned.match || 0, t = m.time - 3.4; if (n >= 2 || m.half > 1 || m.phase !== 'play') { if (hinted) { hinted = ''; U.tip(''); } return; } const p = m.you; let say = '';
      if (t > 0.2 && t < 5.5) say = p.keeper ? touch ? 'Swipe on the right to dive' : 'Drag to dive when they shoot' : touch ? 'Slide your left thumb to run' : 'Run with the arrow keys or WASD. Hold Shift to sprint';
      else if (t > 6.5 && t < 12 && p.keeper) say = touch ? 'Your left thumb moves you' : 'The arrow keys move you';
      else if (t > 6.5 && t < 12) say = m.owner === p ? touch ? 'Hold Shoot for more power' : 'X passes. Hold space to shoot' : 'Press Call and your team will look for you';
      if (say !== hinted) { hinted = say; U.tip(say, say ? touch || p.keeper ? 'side' : 'none' : ''); }
    }
    let hinted = '';

    function finish() {
      const [a, b] = m.teams, y = m.yours, won = a.score > b.score, drawn = a.score === b.score; settings.learned.match = (settings.learned.match || 0) + 1; settings.record[won ? 'won' : drawn ? 'drawn' : 'lost']++;
      const all = a.stats.ball + b.stats.ball || 1, share = Math.round(a.stats.ball / all * 100);
      const many = (n, one, more) => n === 1 ? `1 ${one}` : `${n} ${more || one + 's'}`, mine = m.you.keeper ? [many(y.saves, 'save'), many(y.conceded, 'goal let in', 'goals let in')] : [many(y.goals, 'goal')]; if (!m.you.keeper) for (const [n, one] of [[y.assists, 'assist'], [y.shots, 'shot'], [y.tackles, 'tackle']]) if (n) mine.push(many(n, one)); if (y.passes) mine.push(`${y.completed} of ${y.passes} passes`);
      on.over({ clubs: clubs.slice(), score: [a.score, b.score], title: won ? 'You won!' : drawn ? 'A draw' : `${clubs[1].name} won`, you: mine.join(', '), rows: [['Shots', a.stats.shots, b.stats.shots], ['On target', a.stats.onTarget, b.stats.onTarget], ['Possession', share + '%', 100 - share + '%']], record: Object.assign({}, settings.record) });
    }

    return {
      build, start, frame, show, decor, pad,
      get match() { return m; }, get rate() { return rate; },
      // Can the match in progress go on with the settings as they are now?
      canCarryOn: () => !!m && m.phase !== 'full' && clubs[0] === PS.CLUBS[settings.club] && m.you.role.id === settings.position && m.level === settings.level,
      pause(yes) { paused = yes; pad.on(!yes); if (yes) { A.tension(0); U.tip(''); hinted = ''; } },
      resume() { show(true); paused = false; told = null; cutTo = ''; go(true); },
      drop() { m = null; }, resize() { if (m && set.visible) go(true); }
    };
  }

  PS.matchday = { create };
})(window);
