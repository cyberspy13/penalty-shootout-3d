// The football: twenty white and twelve dark panels with stitched seams, plus its trail and shadow.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE, R = PS.BALL.r;

  // Panel centres: the corners of an icosahedron are the dark panels, its faces the white ones.
  function panels() {
    const f = (1 + Math.sqrt(5)) / 2, c = [];
    for (const a of [-1, 1]) for (const b of [-f, f]) c.push([0, a, b], [a, b, 0], [b, 0, a]);
    const v = c.map(p => new T.Vector3(...p).normalize()), out = v.map(p => new T.Vector4(p.x, p.y, p.z, 1 / 2.32744));
    const near = Math.cos(1.2);                         // neighbours are 63 degrees apart
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
      if (v[i].dot(v[j]) > near && v[j].dot(v[k]) > near && v[i].dot(v[k]) > near) { const m = v[i].clone().add(v[j]).add(v[k]).normalize(); out.push(new T.Vector4(m.x, m.y, m.z, 1 / 2.26728)); }
    }
    return out;
  }

  function material() {
    const m = new T.MeshPhysicalMaterial({ roughness: 0.36, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.25 });
    const list = panels();
    m.onBeforeCompile = s => {
      s.uniforms.uPanel = { value: list };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOnBall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOnBall = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vOnBall; uniform vec4 uPanel[32]; float seamGap;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 on = normalize(vOnBall); float best = -9.0, next = -9.0; int which = 0;
          for (int i = 0; i < 32; i++) { float d = dot(on, uPanel[i].xyz) * uPanel[i].w; if (d > best) { next = best; best = d; which = i; } else if (d > next) next = d; }
          seamGap = (best - next) * 6.0;
          float px = fwidth(seamGap) + 1e-5, seam = smoothstep(0.012 - px, 0.050 + px, seamGap);
          vec3 panel = which < 12 ? vec3(0.018, 0.022, 0.035) : vec3(0.86, 0.87, 0.85);
          diffuseColor.rgb = mix(which < 12 ? vec3(0.006) : vec3(0.23, 0.24, 0.25), panel, seam);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float puff = smoothstep(0.0, 0.34, seamGap); vec2 e = vec2(dFdx(puff), dFdy(puff)); vec3 round = normalize(vNormal) * 0.11, sx = dFdx(round), sy = dFdy(round);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (e.x * r1 + e.y * r2) * 0.0042;
            normal = normalize(abs(det) * normal - g); }`);
    };
    return m;
  }

  // Soft dark patch that sits a thing on the ground.
  let blobMap;
  function blob(size, strength) {
    if (!blobMap) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,0.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); blobMap = new T.CanvasTexture(c);
    }
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: blobMap, transparent: true, depthWrite: false, opacity: strength, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.x = -Math.PI / 2; m.scale.setScalar(size); m.position.y = 0.012; m.renderOrder = 1; m.userData.strength = strength;
    return m;
  }

  const N = 26;
  function trail() {
    const pos = new Float32Array(N * 6), col = new Float32Array(N * 8), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage)); g.setIndex(idx);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false })); m.frustumCulled = false; m.renderOrder = 3;
    const pts = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    return {
      mesh: m,
      clear() { pts.length = 0; m.visible = false; },
      update(p, live, camera, tint) {
        if (live) { const l = pts[0]; if (!l || l.distanceToSquared(p) > 0.012) pts.unshift(p.clone()); if (pts.length > N) pts.length = N; } else if (pts.length) pts.pop();
        m.visible = pts.length > 2; if (!m.visible) return;
        for (let i = 0; i < N; i++) {
          const q = pts[Math.min(i, pts.length - 1)], o = pts[Math.min(i + 1, pts.length - 1)], prev = pts[Math.max(0, Math.min(i, pts.length - 1) - 1)];
          a.subVectors(prev, o); b.subVectors(camera.position, q); c.crossVectors(a, b); if (c.lengthSq() < 1e-9) c.set(0, 1, 0); c.normalize();
          const k = Math.max(0, 1 - i / (pts.length - 1)), w = R * 0.85 * k, f = i < pts.length ? k * k * 0.34 : 0;
          pos.set([q.x + c.x * w, q.y + c.y * w, q.z + c.z * w, q.x - c.x * w, q.y - c.y * w, q.z - c.z * w], i * 6);
          col.set([tint.r, tint.g, tint.b, f, tint.r, tint.g, tint.b, f], i * 8);
        }
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      }
    };
  }

  function create() {
    const mesh = new T.Mesh(new T.SphereGeometry(R, 40, 28), material()); mesh.castShadow = true; mesh.receiveShadow = true;
    const shadow = blob(0.42, 0.62), tail = trail(), q = new T.Quaternion(), axis = new T.Vector3();
    return {
      mesh, shadow, trail: tail,
      // Turn the ball by its spin (radians per second around each axis).
      roll(x, y, z, dt) { const w = Math.hypot(x, y, z); if (w > 1e-3) mesh.quaternion.premultiply(q.setFromAxisAngle(axis.set(x / w, y / w, z / w), w * dt)); },
      place(b) { mesh.position.set(b.x, b.y, b.z); const h = Math.max(0, b.y - R); shadow.position.set(b.x, 0.012, b.z); shadow.scale.setScalar(0.40 + h * 0.35); shadow.material.opacity = 0.62 * Math.exp(-h * 1.5); shadow.visible = b.y < 3 && b.z > -10; }
    };
  }

  PS.ball = { create, blob };
})(window);
