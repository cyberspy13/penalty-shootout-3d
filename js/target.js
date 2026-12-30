// The rings on the goal: where the AI's shot is going, or where you are aiming, how hard and by which path.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const SIZE = 0.24, BLOCKS = 22, DOTS = 24, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function create() {
    const group = new T.Group(), spot = new T.Group(); group.visible = false; group.add(spot);
    const flat = o => new T.MeshBasicMaterial(Object.assign({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }, o));
    const ring = new T.Mesh(new T.TorusGeometry(SIZE, 0.026, 10, 44), flat()), dot = new T.Mesh(new T.SphereGeometry(0.042, 14, 10), ring.material), closing = new T.Mesh(new T.TorusGeometry(SIZE, 0.017, 8, 44), flat());
    const blocks = new T.InstancedMesh(new T.BoxGeometry(0.046, 0.10, 0.05), flat(), BLOCKS), dots = new T.InstancedMesh(new T.SphereGeometry(0.05, 10, 8), flat(), DOTS);
    spot.add(ring, dot, closing, blocks); group.add(dots); blocks.frustumCulled = dots.frustumCulled = false;
    for (const m of [ring, dot, closing, blocks, dots]) m.renderOrder = 5;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), z = new T.Vector3(0, 0, 1), p = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
    for (let i = 0; i < BLOCKS; i++) {
      const a = -i / BLOCKS * Math.PI * 2; q.setFromAxisAngle(z, a);
      blocks.setMatrixAt(i, m4.compose(p.set(-Math.sin(a) * 0.37, Math.cos(a) * 0.37, 0), q, s.set(1, 1, 1))); blocks.setColorAt(i, c.set('#fff'));
    }
    let fade = 0, gone = 0, t = 0, path = null;
    return {
      group,
      // Show the ring at x, y on the goal. z: somewhere else than on the goal line.
      at(x, y, hex, z) { group.visible = true; spot.position.set(x, y, z === undefined ? 0.08 : z); ring.material.color.set(hex); dots.material.color.set(hex); gone = 0; fade = 1; },
      // k: 1 far out, 0 closed on the ring; the moment it closes, the ball arrives. Negative: none.
      close(k, hex) { closing.visible = k >= 0; if (k >= 0) { closing.scale.setScalar(1 + clamp(k, 0, 1) * 3.2); closing.material.color.set(hex); } },
      // 0 to 1, past "wild" it gets harder to keep the ball down. Negative: none.
      power(k, wild) {
        blocks.visible = k >= 0; if (k < 0) return;
        for (let i = 0; i < BLOCKS; i++) blocks.setColorAt(i, c.set((i + 0.5) / BLOCKS > k ? '#24382e' : (i + 0.5) / BLOCKS > wild ? '#ff5a36' : '#d4f01e'));
        blocks.instanceColor.needsUpdate = true;
      },
      // Dots along the way there: [[x, y, z], ...] from the ball to the goal.
      path(points) { path = points; dots.visible = !!points; },
      hide(seconds) { if (!group.visible || gone) return; gone = seconds || 0.001; },
      update(dt, camera, height) {
        if (!group.visible) return;
        t += dt; if (gone) { fade -= dt / gone; if (fade <= 0) { group.visible = false; gone = 0; return; } }
        // Never too small to see on a phone.
        const metre = height / (2 * camera.position.distanceTo(spot.position) * Math.tan(camera.fov * Math.PI / 360));
        spot.scale.setScalar(Math.max(1, 15 / (SIZE * metre)) * (1 + Math.sin(t * 9) * 0.035)); spot.quaternion.copy(camera.quaternion);
        ring.material.opacity = blocks.material.opacity = fade; closing.material.opacity = fade * 0.9; dots.material.opacity = fade * 0.75;
        if (path) for (let i = 0; i < DOTS; i++) {
          const f = ((i + (t * 1.6) % 1) / DOTS) * (path.length - 1), j = Math.min(path.length - 2, Math.floor(f)), k = f - j, a = path[j], b = path[j + 1];
          p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
          dots.setMatrixAt(i, m4.compose(p, q.identity(), s.setScalar(clamp(camera.position.distanceTo(p) / 11, 0.35, 2.4))));
        }
        dots.instanceMatrix.needsUpdate = true;
      }
    };
  }

  PS.target = { create };
})(window);
