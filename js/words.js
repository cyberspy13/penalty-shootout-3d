// Solid 3D words ("GOAL!", "SAVED!") that tumble in letter by letter, and the confetti.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const cache = {};
  function letter(ch) {
    if (cache[ch]) return cache[ch];
    const [wide, d] = PS.LETTERS[ch], path = new T.ShapePath(), k = 1 / 1000;
    for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const n = m[2].trim().split(/\s+/).map(v => v * k);
      if (m[1] === 'M') path.moveTo(n[0], n[1]);
      else if (m[1] === 'L') path.lineTo(n[0], n[1]);
      else if (m[1] === 'Q') path.quadraticCurveTo(...n);
      else if (m[1] === 'C') path.bezierCurveTo(...n);
    }
    const g = new T.ExtrudeGeometry(path.toShapes(), { depth: 0.24, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.020, bevelSegments: 2, curveSegments: 5 });
    g.translate(-wide * k / 2, -0.5, -0.12);
    return cache[ch] = { geometry: g, wide: wide * k };
  }

  function word(text, face, side) {
    const g = new T.Group(), gap = 0.055, list = [];
    let total = 0; for (const ch of text) total += (ch === ' ' ? 0.30 : letter(ch).wide) + gap;
    let x = -total / 2;
    for (const ch of text) {
      if (ch === ' ') { x += 0.30 + gap; continue; }
      const l = letter(ch), m = new T.Mesh(l.geometry, [face, side]);
      m.position.x = x + l.wide / 2; m.userData.x = m.position.x; x += l.wide + gap; g.add(m); list.push(m);
    }
    g.userData.width = total; g.userData.letters = list;
    return g;
  }

  const mats = {};
  const paint = (hex, deep) => mats[hex] || (mats[hex] = [new T.MeshStandardMaterial({ color: hex, roughness: 0.32, metalness: 0.15, emissive: hex, emissiveIntensity: 0.42, fog: false }), new T.MeshStandardMaterial({ color: deep, roughness: 0.45, metalness: 0.2, emissive: deep, emissiveIntensity: 0.25, fog: false })]);

  // Words float in front of the camera, at the same size on any screen.
  function createBanner() {
    const holder = new T.Group(); let now = null, t = 0, life = 0;
    const back = v => { const c = 1.9, k = v - 1; return 1 + (c + 1) * k * k * k + c * k * k; };
    return {
      holder,
      show(text, hex, deep, seconds) { if (now) holder.remove(now); const [a, b] = paint(hex, deep); now = word(text, a, b); holder.add(now); t = 0; life = seconds || 2; },
      hide() { life = Math.min(life, t + 0.25); },
      clear() { if (now) holder.remove(now); now = null; },
      update(dt, camera) {
        if (!now) return;
        t += dt;
        if (t > life + 0.3) { holder.remove(now); now = null; return; }
        // Close to the camera, so that the net and the players never get in front of the words.
        const far = 2.2, tall = 2 * far * Math.tan(camera.fov * Math.PI / 360), wide = tall * camera.aspect;
        const size = Math.min(tall * 0.20, wide * 0.80 / now.userData.width);
        now.scale.setScalar(size);
        now.position.set(0, tall * (camera.aspect < 1 ? 0.29 : 0.235), -far); now.rotation.set(-0.06, Math.sin(t * 1.4) * 0.20, 0);
        holder.position.copy(camera.position); holder.quaternion.copy(camera.quaternion);
        now.userData.letters.forEach((m, i) => {
          const a = clamp((t - i * 0.055) / 0.42, 0, 1), out = clamp((t - life - i * 0.02) / 0.22, 0, 1), k = back(a);
          m.scale.setScalar(Math.max(0.001, k * (1 - out))); m.rotation.set((1 - k) * -2.6 + out * 1.5, (1 - k) * 1.2, 0);
          m.position.y = (1 - k) * -1.1 + Math.sin(t * 3 - i * 0.5) * 0.025 * a; m.position.x = m.userData.x;
        });
      }
    };
  }

  // The name of the game, in the part of the screen the menu leaves free.
  function createTitle() {
    const holder = new T.Group(), lines = new T.Group(), box = new T.Box3(); holder.visible = false; holder.add(lines);
    let t = 0, a, b, wide, tall, low = false, now = '';
    // Two lines, each [words, colour, colour of the sides]; the lower one gets as wide as the upper one, or the other way round.
    // front: across the bottom of the picture, in front of whoever stands there.
    function set(top, under, front) {
      const id = top + '|' + under; low = !!front; if (id === now) return; now = id; lines.clear(); lines.scale.setScalar(1); lines.position.set(0, 0, 0); lines.rotation.set(0, 0, 0);
      a = word(top[0], ...paint(top[1], top[2])); b = word(under[0], ...paint(under[1], under[2]));
      const k = Math.min(1, a.userData.width / b.userData.width); wide = Math.max(a.userData.width, b.userData.width * k); b.scale.setScalar(k); b.position.y = 0.5 * k; a.position.y = 0.7 * k + 0.80; lines.add(a, b);
      const off = holder.parent; if (off) off.remove(holder); holder.position.set(0, 0, 0); holder.quaternion.identity(); holder.updateMatrixWorld(true); box.setFromObject(lines); tall = box.max.y - box.min.y; if (off) off.add(holder);
    }
    set(['PENALTY', '#d4f01e', '#5f7400'], ['SHOOT-OUT 3D', '#f7faf2', '#6d7f75']);
    return {
      holder, set,
      // free: width and height of the empty part, as a share of the screen.
      update(dt, camera, free) {
        if (!holder.visible) return;
        t += dt; const far = low ? 1.7 : 5, H = 2 * far * Math.tan(camera.fov * Math.PI / 360), h = H * free.h, w = H * camera.aspect * free.w;
        const size = Math.min(w * (low ? 0.66 : 0.76) / wide, h * 0.27 / tall);
        lines.scale.setScalar(size); lines.position.set(0, low ? -h * 0.45 - box.min.y * size : h * 0.44 - box.max.y * size, -far); lines.rotation.set(-0.05, Math.sin(t * 0.8) * 0.17, 0);
        holder.position.copy(camera.position); holder.quaternion.copy(camera.quaternion);
        for (const l of [a, b]) l.userData.letters.forEach((m, i) => { m.position.y = Math.sin(t * 2 - i * 0.45) * 0.018; });
      }
    };
  }

  function createConfetti(count) {
    const g = new T.PlaneGeometry(0.075, 0.115), m = new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: '#30343a' });
    const mesh = new T.InstancedMesh(g, m, count); mesh.frustumCulled = false; mesh.visible = false;
    const bits = Array.from({ length: count }, () => ({ p: new T.Vector3(), v: new T.Vector3(), a: new T.Vector3(), w: 0, r: 0 }));
    const mt = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), c = new T.Color(); let t = 99;
    return {
      mesh,
      burst(from, colours, spread) {
        t = 0; mesh.visible = true;
        bits.forEach((b, i) => {
          const s = i % 2 ? 1 : -1; b.p.set(from.x + s * spread, from.y, from.z + (Math.random() - 0.5) * 1.5);
          b.v.set(-s * (0.8 + Math.random() * 4.6), 5.5 + Math.random() * 6.5, (Math.random() - 0.35) * 4.5); b.a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); b.w = 5 + Math.random() * 11; b.r = Math.random() * 6;
          mesh.setColorAt(i, c.set(colours[i % colours.length]));
        });
        mesh.instanceColor.needsUpdate = true;
      },
      clear() { mesh.visible = false; },
      update(dt) {
        if (!mesh.visible) return;
        t += dt; if (t > 7) { mesh.visible = false; return; }
        for (let i = 0; i < count; i++) {
          const b = bits[i], d = Math.exp(-dt * 1.7);
          if (b.p.y > 0.02) { b.v.y -= 6.2 * dt; b.v.multiplyScalar(d); b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(t * 3 + b.r) * dt * 0.5; b.r += b.w * dt; } else b.p.y = 0.015;
          mt.compose(b.p, b.p.y > 0.02 ? q.setFromAxisAngle(b.a, b.r) : q.setFromAxisAngle(FLAT, Math.PI / 2), one); mesh.setMatrixAt(i, mt);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }
  const FLAT = new T.Vector3(1, 0, 0);

  PS.words = { word, createBanner, createTitle, createConfetti };
})(window);
