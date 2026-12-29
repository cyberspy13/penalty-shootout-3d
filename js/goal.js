// The goal: posts, frame, and a net that is a real sheet of cloth, so it bulges when the ball hits it.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const { half: W, height: H, post: P, depthTop: DT, depthBottom: DB } = PS.GOAL, R = PS.BALL.r;
  const depth = PS.physics.netDepth;
  const NX = 30, JT = 5, JB = 11;          // squares across, along the roof and down the back
  const STEP = 1 / 120;

  // One repeat of a hexagonal mesh.
  function netTexture() {
    const w = 128, a = w / Math.sqrt(3), h = Math.round(3 * a), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.lineCap = 'round';
    const edges = [[w / 2, 0, w, a / 2], [w, a / 2, w, 1.5 * a], [w, 1.5 * a, w / 2, 2 * a], [w / 2, 2 * a, 0, 1.5 * a], [0, 1.5 * a, 0, a / 2], [0, a / 2, w / 2, 0], [w / 2, 2 * a, w / 2, 3 * a]];
    for (const [width, colour] of [[10.5, '#c3cad4'], [6.5, '#ffffff']]) {
      g.lineWidth = width; g.strokeStyle = colour;
      for (const [x1, y1, x2, y2] of edges) for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x1 + ox, y1 + oy); g.lineTo(x2 + ox, y2 + oy); g.stroke(); }
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  function makeNet() {
    const nodes = [], index = new Map(), pin = [], normals = [];
    function node(x, y, z, fixed, n) {
      const key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500);
      let i = index.get(key);
      if (i === undefined) { i = nodes.length; index.set(key, i); nodes.push([x, y, z]); pin.push(fixed); normals.push(n); }
      else if (fixed) pin[i] = true;
      return i;
    }
    const lean = DB - DT, ll = Math.hypot(lean, H), back = [0, lean / ll, -H / ll];
    const sheets = [];
    // Roof and back in one piece.
    const main = [];
    for (let j = 0; j <= JT + JB; j++) {
      const row = [], y = j <= JT ? H : H * (1 - (j - JT) / JB), z = j <= JT ? -DT * j / JT : -depth(y);
      for (let i = 0; i <= NX; i++) row.push(node(-W + 2 * W * i / NX, y, z, j === 0 || j === JT + JB || i === 0 || i === NX, j < JT ? [0, 1, 0] : back));
      main.push(row);
    }
    sheets.push(main);
    for (const s of [-1, 1]) {
      const side = [];
      for (let r = 0; r <= JB; r++) {
        const row = [], y = H * (1 - r / JB);
        for (let c = 0; c <= JT; c++) row.push(node(s * W, y, -depth(y) * c / JT, c === 0 || c === JT || r === 0 || r === JB, [s, 0, 0]));
        side.push(row);
      }
      sheets.push(side);
    }

    const n = nodes.length, pos = new Float32Array(n * 3), old = new Float32Array(n * 3), rest = new Float32Array(n * 3);
    nodes.forEach((p, i) => { rest.set(p, i * 3); }); pos.set(rest); old.set(rest);
    const links = [], seen = new Set();
    const link = (a, b) => { const k = a < b ? a * 5000 + b : b * 5000 + a; if (a === b || seen.has(k) || (pin[a] && pin[b])) return; seen.add(k); links.push(a, b, Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]) * 1.012); };
    for (const sh of sheets) for (let j = 0; j < sh.length; j++) for (let i = 0; i < sh[j].length; i++) { if (i + 1 < sh[j].length) link(sh[j][i], sh[j][i + 1]); if (j + 1 < sh.length) link(sh[j][i], sh[j + 1][i]); }

    // What is drawn: every sheet has its own points so the mesh pattern stays straight.
    const from = [], uv = [], idx = [], tw = 0.125, th = tw * Math.sqrt(3);
    for (const sh of sheets) {
      const base = from.length; let run = 0;
      for (let j = 0; j < sh.length; j++) {
        if (j) { const a = sh[j - 1][1] * 3, b = sh[j][1] * 3; run += Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]); }
        for (let i = 0; i < sh[j].length; i++) { const k = sh[j][i], across = sh === main ? rest[k * 3] : rest[k * 3 + 2]; from.push(k); uv.push(across / tw, run / th); }
      }
      const w = sh[0].length;
      for (let j = 0; j < sh.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = base + j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    const geo = new T.BufferGeometry(), drawn = new Float32Array(from.length * 3);
    geo.setAttribute('position', new T.BufferAttribute(drawn, 3).setUsage(T.DynamicDrawUsage)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const uniforms = { uBoost: { value: 1.5 }, uNear: { value: 0 } };
    const mat = new T.MeshLambertMaterial({ map: netTexture(), transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, emissive: '#59606a' });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBoost, uNear;')
        .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.a = min(1.0, diffuseColor.a * uBoost) * mix(1.0, smoothstep(2.0, 14.0, length(vViewPosition)) * 0.5 + 0.16, uNear);');
    };
    const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2;

    let calm = 0, spare = 0;
    function draw() {
      for (let i = 0; i < from.length; i++) { const k = from[i] * 3; drawn[i * 3] = pos[k]; drawn[i * 3 + 1] = pos[k + 1]; drawn[i * 3 + 2] = pos[k + 2]; }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    }
    function tick(ball) {
      let moved = 0;
      for (let i = 0; i < n; i++) {
        if (pin[i]) continue;
        const k = i * 3;
        for (let a = 0; a < 3; a++) {
          const p = pos[k + a], v = (p - old[k + a]) * 0.972; old[k + a] = p;
          // Hangs a little, and is pulled back to its shape by the cords.
          pos[k + a] = p + v + (a === 1 ? -2.2 : 0) * STEP * STEP + (rest[k + a] - p) * 0.0085;
          moved = Math.max(moved, Math.abs(v));
        }
      }
      let touching = false;
      if (ball && ball.z < 0.1 && ball.z > -DB - 1.4 && Math.abs(ball.x) < W + 1 && ball.y < H + 1) {
        const inside = ball.inside ? 1 : -1;
        for (let i = 0; i < n; i++) {
          if (pin[i]) continue;
          const k = i * 3, nn = normals[i], dx = ball.x - rest[k], dy = ball.y - rest[k + 1], dz = ball.z - rest[k + 2];
          const off = dx * nn[0] + dy * nn[1] + dz * nn[2], flat2 = dx * dx + dy * dy + dz * dz - off * off;
          if (flat2 > 0.8 || Math.abs(off) > 1.3) continue;
          const press = inside > 0 ? off + R : R - off;
          if (press <= 0) continue;
          const want = press * Math.exp(-flat2 / 0.11) * inside;
          const now = (pos[k] - rest[k]) * nn[0] + (pos[k + 1] - rest[k + 1]) * nn[1] + (pos[k + 2] - rest[k + 2]) * nn[2];
          if (inside > 0 ? now < want : now > want) { const d = want - now; pos[k] += nn[0] * d; pos[k + 1] += nn[1] * d; pos[k + 2] += nn[2] * d; touching = true; }
        }
      }
      for (let pass = 0; pass < 5; pass++) for (let q = 0; q < links.length; q += 3) {
        const a = links[q] * 3, b = links[q + 1] * 3, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l <= links[q + 2]) continue;      // cords pull, they never push
        const pa = pin[links[q]], pb = pin[links[q + 1]], f = (l - links[q + 2]) / l * (pa || pb ? 1 : 0.5) * 0.9;
        if (!pa) { pos[a] += dx * f; pos[a + 1] += dy * f; pos[a + 2] += dz * f; }
        if (!pb) { pos[b] -= dx * f; pos[b + 1] -= dy * f; pos[b + 2] -= dz * f; }
      }
      return touching || moved > 0.00035;
    }
    for (let i = 0; i < 90; i++) tick(null);
    draw();
    return {
      mesh, uniforms,
      wake() { calm = 0; },
      update(dt, ball) {
        const busy = ball && !ball.asleep && ball.z < 0.3 && ball.z > -4;
        if (busy) calm = 0;
        if (calm > 0.7) return;
        spare = Math.min(spare + dt, STEP * 6); let live = false;
        while (spare >= STEP) { live = tick(ball) || live; spare -= STEP; }
        calm = live ? 0 : calm + dt;
        draw();
      }
    };
  }

  function tube(points, r, mat) {
    const g = new T.Group(), up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < points.length - 1; i++) {
      const a = new T.Vector3(...points[i]), b = new T.Vector3(...points[i + 1]), d = b.clone().sub(a), l = d.length();
      const m = new T.Mesh(new T.CylinderGeometry(r, r, l, 14), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const j = new T.Mesh(new T.SphereGeometry(r, 14, 10), mat); j.position.copy(b); g.add(j);
    }
    return g;
  }

  function create() {
    const group = new T.Group();
    const paint = new T.MeshStandardMaterial({ color: '#f7f8f4', roughness: 0.26, metalness: 0.05 }), steel = new T.MeshStandardMaterial({ color: '#aab2bd', roughness: 0.4, metalness: 0.4 });
    const x = W + P, y = H + P, frame = tube([[-x, 0, 0], [-x, y, 0], [x, y, 0], [x, 0, 0]], P, paint);
    group.add(frame);
    for (const s of [-1, 1]) group.add(tube([[s * x, y - 0.02, 0], [s * x, y - 0.03, -DT], [s * x, 0.03, -DB]], 0.022, steel));
    group.add(tube([[-x, 0.025, -DB], [x, 0.025, -DB]], 0.022, steel));
    const net = makeNet(); group.add(net.mesh);
    // A plain copy for the far end of the pitch.
    const far = new T.Group(); far.add(frame.clone()); far.children[0].traverse(o => { o.castShadow = false; });
    far.position.z = PS.PITCH.length; far.rotation.y = Math.PI;
    return { group, far, net, frame };
  }

  PS.goal = { create };
})(window);
