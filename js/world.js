// Puts the 3D scene together: renderer, lights, stadium, goal, ball, both players and the camera.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0);

  // fans: people in the stands. coarse: bigger means fewer triangles per player.
  const QUALITY = {
    high:   { fans: 13500, shadow: 2048, lights: 2, coarse: 1.35, ratio: 2, confetti: 260 },
    medium: { fans: 8600, shadow: 2048, lights: 1, coarse: 1.5, ratio: 2, confetti: 180 },
    low:    { fans: 4200, shadow: 1024, lights: 1, coarse: 1.7, ratio: 1.5, confetti: 110 }
  };
  function pickQuality() {
    const asked = new URLSearchParams(location.search).get('quality');
    if (QUALITY[asked]) return asked;
    const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 4;
    if (touch) return cores <= 4 && memory <= 3 ? 'low' : 'medium';
    return cores >= 8 ? 'high' : 'medium';
  }

  // ---- Where the camera goes. Each view is {at, look, fov}. ----

  // Behind and above the goal, like the TV camera: you are below the crossbar, the ball and the
  // taker are above it, and both posts are in view.
  function keeperView(distance, aspect) {
    const wide = clamp((aspect - 0.6) / 1.0, 0, 1), d = Math.PI / 180, back = lerp(12.5, 8.4, wide);
    const r = back / (back + distance), y = clamp((2.86 - 0.11 * r) / (1 - r), 3.6, lerp(6.4, 5.2, wide));
    // From the grass behind the line up to some crowd above the taker.
    const low = Math.atan((-0.42 - y) / back), taker = Math.atan((2.0 - y) / (back + distance + 4.2)), high = Math.max(taker + 5.5 * d, 3.2 * d);
    const fov = Math.max(high - low, 2 * Math.atan(lerp(4.05, 4.3, wide) / back / aspect)), tilt = (high + low) / 2 + lerp(-0.045, 0, wide);
    return { at: V(0, y, -back), look: V(0, y + Math.tan(tilt) * 10, -back + 10), fov: clamp(fov / d, 24, 74) };
  }

  // Behind the ball, a step to the side so the taker does not hide the goalkeeper.
  function takerView(distance, aspect) {
    const far = clamp((distance - 11) / 24, -0.2, 1), wide = clamp((aspect - 0.6) / 1.0, 0, 1);
    const back = lerp(4.9, 6.6, Math.max(0, far)), y = lerp(2.05, 2.75, Math.max(0, far)), x = lerp(0.55, 0.95, wide);
    const z = distance + back, d = Math.PI / 180;
    // Everything from the ball at the bottom to some crowd above the bar.
    const low = -Math.atan(y / (back - lerp(1.0, 0.5, wide))), high = Math.atan((2.5 + lerp(4.6, 1.9, wide) + far * 1.5 - y) / z);
    const across = 2 * Math.atan(3.66 * lerp(1.16, 1.3, wide) / z);
    const fov = clamp(Math.max(high - low + 3 * d, 2 * Math.atan(Math.tan(across / 2) / aspect)) / d, 22, 70) * d;
    const tilt = (high + low) / 2 + lerp(0.02, 0.0, wide);
    // Straight at the goal on a narrow screen; on a wide one, turned a little so the taker is in the picture too.
    const goal = Math.atan(x / z), turn = lerp(goal, Math.max(goal, Math.atan(Math.tan(fov / 2) * aspect) * 0.30), wide);
    return { at: V(x, y, z), look: V(x - Math.tan(turn) * 10, y + Math.tan(tilt) * 10, z - 10), fov: fov / d };
  }

  function create(canvas) {
    const level = pickQuality(), Q = QUALITY[level];
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(); scene.fog = new T.Fog('#5b5673', 70, 330);
    const camera = new T.PerspectiveCamera(45, 1, 0.08, 900);

    const stadium = PS.stadium.create(renderer, Q); scene.add(stadium.group);
    scene.environment = stadium.reflections; scene.environmentIntensity = 0.36;

    // Dusk: cool floodlights from the roof, warm light from the low sun.
    scene.add(new T.HemisphereLight('#b4c6f0', '#46602c', 0.95));
    const lamps = [];
    const lamp = (x, y, z, power, colour, shadow) => {
      const l = new T.DirectionalLight(colour, power); l.userData.from = V(x, y, z); scene.add(l, l.target);
      if (shadow) { l.castShadow = true; l.shadow.mapSize.setScalar(lamps.length ? Q.shadow / 2 : Q.shadow); l.shadow.normalBias = 0.018; l.shadow.bias = -0.0004; l.shadow.radius = 2.2; }
      lamps.push(l); return l;
    };
    const away = V(), sideways = V(), upwards = V();
    lamp(-24, 36, 20, 2.5, '#f3f6ff', true);
    lamp(27, 34, -12, 1.35, '#e6efff', Q.lights > 1);
    lamp(-22, 14, 90, 1.05, '#ff9a55', false);

    const goal = PS.goal.create(); scene.add(goal.group, goal.far);
    const ball = PS.ball.create(); scene.add(ball.mesh, ball.shadow, ball.trail.mesh);
    const banner = PS.words.createBanner(); scene.add(banner.holder);
    const title = PS.words.createTitle(); scene.add(title.holder);
    const confetti = PS.words.createConfetti(Q.confetti); scene.add(confetti.mesh);
    const target = PS.target.create(); scene.add(target.group);

    const keeperBody = PS.body.createPlayer({ keeper: true, coarse: Q.coarse }), takerBody = PS.body.createPlayer({ keeper: false, coarse: Q.coarse });
    scene.add(keeperBody.group, takerBody.group);
    const keeper = new PS.moves.Keeper(new PS.rig.Rig(keeperBody)), taker = new PS.moves.Taker(new PS.rig.Rig(takerBody));
    keeperBody.group.position.set(0, 0, PS.duel.STAND);
    takerBody.group.rotation.y = Math.PI;
    const steps = []; for (let i = 0; i < 4; i++) { const b = PS.ball.blob(0.5, 0.42); steps.push(b); scene.add(b); }

    // The referee keeps an eye on things from the edge of the box.
    const refBody = PS.body.createPlayer({ keeper: false, coarse: Q.coarse * 1.15 }), refRig = new PS.rig.Rig(refBody); scene.add(refBody.group);
    refBody.dress(PS.KITS.ref, { name: '', number: '', skin: '#c98f68', hair: '#5b5148', style: 'short', boots: '#101216' });
    const refPose = PS.rig.pose({}, PS.moves.poses.STAND); let refClock = 0;

    const view = { at: V(0, 6, 30), look: V(0, 1.5, 0), fov: 45 }, want = { at: V(), look: V(), fov: 45 };
    want.at.copy(view.at); want.look.copy(view.look);
    let pull = 3, shake = 0, shiftX = 0, shiftY = 0;
    const size = { w: 1, h: 1, ratio: 1 };

    const world = {
      renderer, scene, camera, stadium, goal, ball, banner, title, confetti, target, keeper, taker, keeperBody, takerBody, refBody, refRig, level, Q, view, want, size, steps,
      keeperView, takerView, distance: PS.DISTANCE.start,

      // Shadows are only worked out around x, z; reach: how far to each side.
      light(x, z, reach) {
        for (const l of lamps) {
          l.target.position.set(x, 0, z);
          // When it follows a match it moves by whole shadow pixels, so that the edges of the shadows stay still.
          if (l.castShadow && !world.penalties) { const p = 2 * reach / l.shadow.mapSize.x, d = away.copy(l.userData.from).normalize(), u = sideways.set(d.z, 0, -d.x).normalize(), w = upwards.crossVectors(d, u), a = l.target.position.dot(u), b = l.target.position.dot(w); l.target.position.addScaledVector(u, Math.round(a / p) * p - a).addScaledVector(w, Math.round(b / p) * p - b); }
          l.position.copy(l.userData.from).add(l.target.position); l.target.updateMatrixWorld();
          if (l.castShadow && l.userData.reach !== reach) { l.userData.reach = reach; const c = l.shadow.camera; c.left = -reach; c.right = reach; c.top = reach; c.bottom = -reach; c.near = 5; c.far = 90; c.updateProjectionMatrix(); }
        }
      },
      // The penalty players step aside while a match is on.
      penalties: true,
      setPenalties(on) { world.penalties = on; for (const o of [keeperBody.group, takerBody.group, goal.far, ...steps]) o.visible = on; },

      setDistance(d) {
        world.distance = d;
        takerBody.group.position.set(0, 0, d);
        const u = stadium.pitch.userData.u; u.uSpot.value.set(0, d); u.uSpotOn.value = Math.abs(d - 11) < 0.05 ? 0 : 1;
        refBody.group.position.set(8.6, 0, Math.max(9, d * 0.78)); refBody.group.rotation.y = Math.atan2(-8.6, d * 0.35 - Math.max(9, d * 0.78));
        world.light(0, (d + 1) / 2, Math.hypot(8.2, (d + 9) / 2));                  // around the goal and the ball
      },

      // Move the camera smoothly to a view, or cut straight to it.
      go(v, speed) { want.at.copy(v.at); want.look.copy(v.look); want.fov = v.fov; pull = speed || 3; },
      cut(v) { world.go(v); view.at.copy(v.at); view.look.copy(v.look); view.fov = v.fov; },
      shake(a) { shake = Math.max(shake, a); },
      // Slide the picture sideways or up so menus do not cover the middle of it (share of the screen).
      offset(x, y, now) { shiftX = x; shiftY = y; if (now) { world.sx = x; world.sy = y; } },
      sx: 0, sy: 0,

      update(dt) {
        const k = 1 - Math.exp(-dt * pull);
        view.at.lerp(want.at, k); view.look.lerp(want.look, k); view.fov += (want.fov - view.fov) * k;
        camera.position.copy(view.at);
        if (shake > 0.002) { const s = shake * 0.06; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; shake *= Math.exp(-dt * 7); }
        camera.lookAt(view.look); camera.fov = view.fov;
        world.sx += (shiftX - world.sx) * k; world.sy += (shiftY - world.sy) * k;
        if (Math.abs(world.sx) + Math.abs(world.sy) > 0.001) camera.setViewOffset(size.w, size.h, -world.sx * size.w, -world.sy * size.h, size.w, size.h); else if (camera.view) camera.clearViewOffset();
        camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        stadium.showNear(camera.position.z > -PS.PITCH.boards + 1.6); stadium.showFar(camera.position.z < PS.PITCH.length + PS.PITCH.boards - 1.6);
        goal.net.uniforms.uNear.value = clamp(-camera.position.z / 2.5, 0, 1);
        stadium.update(dt); confetti.update(dt); banner.update(dt, camera); target.update(dt, camera, size.h); if (!world.penalties) return;
        refClock += dt;
        const A = PS.rig.AT; refPose.set(PS.moves.poses.STAND); refPose[A.chest] += Math.sin(refClock * 1.8) * 0.02; refPose[A.hip] += Math.sin(refClock * 0.7) * 0.012;
        refRig.extra.look.copy(ball.mesh.position).applyMatrix4(m4.copy(refBody.group.matrixWorld).invert()); refRig.extra.lookAmount = 0.8; refRig.apply(refPose);
        // Contact shadows under the feet.
        [[keeper, 'ankleL', keeperBody], [keeper, 'ankleR', keeperBody], [taker, 'ankleL', takerBody], [taker, 'ankleR', takerBody]].forEach(([p, j, b], i) => {
          v3.copy(p.rig.at[j]); b.mesh.updateWorldMatrix(true, false); v3.applyMatrix4(b.mesh.matrixWorld);
          steps[i].position.set(v3.x, 0.010 + i * 0.0005, v3.z); steps[i].material.opacity = 0.42 * Math.exp(-Math.max(0, v3.y - 0.09) * 5);
        });
      },
      render() { renderer.render(scene, camera); },

      resize(w, h) {
        size.w = w; size.h = h;
        renderer.setPixelRatio(size.ratio); renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
      },
      // Sharpness follows the speed of the device.
      setRatio(r) { size.ratio = clamp(r, 0.7, Math.min(root.devicePixelRatio || 1, Q.ratio)); renderer.setPixelRatio(size.ratio); renderer.setSize(size.w, size.h, false); },
      // Less to draw, in two steps: one shadow instead of two, then a smaller crowd. The second shadow is faded
      // and no longer worked out; switching it off would rebuild every material and freeze the picture.
      simplify(step) {
        if (step > 1) { stadium.crowd(0.5); return true; }
        const l = lamps[1]; if (!l.castShadow || !l.shadow.autoUpdate) return false;
        l.shadow.autoUpdate = false; l.shadow.intensity = 0; return true;
      },
      // Builds all the materials side by side, which is much quicker than one by one as they are first drawn.
      prepare() { return renderer.compileAsync(scene, camera).catch(() => {}); }
    };
    size.ratio = Math.min(root.devicePixelRatio || 1, Q.ratio);
    world.setDistance(PS.DISTANCE.start);
    return world;
  }
  const v3 = new T.Vector3(), m4 = new T.Matrix4();

  PS.world = { create, keeperView, takerView };
})(window);
