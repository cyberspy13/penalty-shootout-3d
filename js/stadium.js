// The ground: pitch, stands, crowd, boards, floodlights and sky.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;
  const PITCH = PS.PITCH, LEN = PITCH.length, HALF = PITCH.halfWidth;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;

  // The same stadium every time.
  let seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  const NOISE = `
    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
  `;

  // ---------------------------------------------------------------- Pitch
  function grassTile() {
    const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(112,112,112)'; g.fillRect(0, 0, n, n);
    g.lineCap = 'round';
    for (let i = 0; i < 15000; i++) {
      const x = rnd() * n, y = rnd() * n, a = -Math.PI / 2 + (rnd() - 0.5) * 1.7 + Math.sin(x * 0.02) * 0.4, l = 9 + rnd() * 17;
      const v = i < 5000 ? 40 + rnd() * 70 : 85 + rnd() * 150;
      g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},0.75)`; g.lineWidth = 1.2 + rnd() * 1.7;
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
      for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) {        // wrap around so the tile repeats without seams
        if (x + ox < -30 || x + ox > n + 30 || y + oy < -30 || y + oy > n + 30) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx * 0.5, y + oy + dy * 0.6, x + ox + dx, y + oy + dy); g.stroke();
      }
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.NoColorSpace;
    return t;
  }

  // Soft random patches that repeat without seams, for patches in the turf.
  function patchTile() {
    const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), sum = new Float32Array(n * n);
    for (const [cells, amount] of [[4, 0.42], [9, 0.32], [23, 0.26]]) {
      const v = Float32Array.from({ length: cells * cells }, rnd);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const fx = x / n * cells, fy = y / n * cells, i = fx | 0, j = fy | 0; let u = fx - i, w = fy - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
        const at = (a, b) => v[(a % cells) + (b % cells) * cells]; sum[x + y * n] += amount * lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), w);
      }
    }
    for (let i = 0; i < n * n; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = clamp(sum[i], 0, 1) * 255; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; return t;
  }

  function makePitch() {
    const geo = new T.PlaneGeometry(110, LEN + 44); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, LEN / 2);
    const mat = new T.MeshLambertMaterial();
    const u = { uGrass: { value: grassTile() }, uPatch: { value: patchTile() }, uSpot: { value: new T.Vector2(0, 11) }, uSpotOn: { value: 0 } };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vG; uniform sampler2D uGrass, uPatch; uniform vec2 uSpot; uniform float uSpotOn; float gLum;
        float boxLine(vec2 p, vec2 h) { vec2 d = abs(p) - h; return abs(length(max(d, 0.0)) + min(max(d.x, d.y), 0.0)); }
        float paint(float d, float w) { float a = max(fwidth(d), 1e-4); return smoothstep(w + a * 0.75, w - a * 0.75, d) * min(1.0, 2.6 * w / a); }
        float lines(vec2 g) {
          float ax = abs(g.x), z = min(g.y, ${LEN.toFixed(1)} - g.y), w = 0.06, m = 0.0;
          if (ax < ${(HALF + 0.3).toFixed(1)} && z > -0.3) {
            m = max(m, paint(abs(z), w) * step(ax, ${HALF.toFixed(1)}));
            m = max(m, paint(abs(ax - ${HALF.toFixed(1)}), w) * step(-0.06, z));
            m = max(m, paint(abs(z - ${(LEN / 2).toFixed(1)}), w));
            m = max(m, paint(boxLine(vec2(ax, z), vec2(20.16, 16.5)), w));
            m = max(m, paint(boxLine(vec2(ax, z), vec2(9.16, 5.5)), w));
            m = max(m, paint(length(vec2(ax, z - 11.0)) - 0.06, 0.055));
            if (z > 16.5) m = max(m, paint(abs(length(vec2(ax, z - 11.0)) - 9.15), w));
            m = max(m, paint(abs(length(vec2(ax, z - ${(LEN / 2).toFixed(1)})) - 9.15), w));
            m = max(m, paint(abs(length(vec2(ax - ${HALF.toFixed(1)}, z)) - 1.0), w) * step(ax, ${HALF.toFixed(1)}));
          }
          return m;
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float inField = step(abs(vG.x), ${HALF.toFixed(1)}) * step(0.0, vG.y) * step(vG.y, ${LEN.toFixed(1)});
          // Two sizes of the same tile, turned, so the eye finds no repeats.
          float gA = texture2D(uGrass, vG * 0.95).r, gB = texture2D(uGrass, vec2(vG.y, -vG.x) * 0.37 + 0.31).r;
          gLum = gA * 0.65 + gB * 0.35;
          float broad = texture2D(uPatch, vG * 0.083).r;
          // Mowing stripes.
          float fz = abs(fract(vG.y / 11.0 - 0.25) - 0.5) * 2.0, az = fwidth(vG.y / 5.5);
          float mow = smoothstep(0.5 - 0.03 - az, 0.5 + 0.03 + az, fz);
          vec3 dark = vec3(0.020, 0.100, 0.014), light = vec3(0.050, 0.182, 0.024);
          vec3 turf = mix(dark, light, mix(0.32, 0.74, mow) * inField + (1.0 - inField) * 0.2);
          turf *= 0.34 + gLum * 1.42; turf *= 0.80 + broad * 0.42;
          // Worn patches in the goalmouth and around the spot.
          float worn = smoothstep(2.6, 0.2, length((vG - vec2(0.0, 0.5)) * vec2(0.62, 1.7))) + smoothstep(0.75, 0.1, length(vG - vec2(0.0, 11.1)));
          turf = mix(turf, vec3(0.105, 0.112, 0.032) * (0.45 + gLum * 1.1), clamp(worn, 0.0, 1.0) * 0.42 * smoothstep(0.32, 0.66, texture2D(uPatch, vG * 0.31).r * 0.5 + gA * 0.6));
          float chalk = lines(vG) * (0.80 + 0.28 * gA);
          // A chalk mark under the ball when it is not on the penalty spot.
          chalk = max(chalk, uSpotOn * paint(length(vG - uSpot) - 0.05, 0.05) * 0.85);
          diffuseColor.rgb = mix(turf, vec3(0.80, 0.83, 0.78), clamp(chalk, 0.0, 1.0) * 0.94);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 e = vec2(dFdx(gLum), dFdy(gLum)); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            vec3 grad = sign(det) * (e.x * r1 + e.y * r2) * 0.012;
            normal = normalize(abs(det) * normal - grad * smoothstep(26.0, 3.0, length(vViewPosition))); }`);
    };
    const m = new T.Mesh(geo, mat); m.receiveShadow = true; m.userData.u = u;
    return m;
  }

  // ---------------------------------------------------------------- Stands
  // The seats follow a rounded rectangle around the pitch. s runs once around it, in metres.
  const RX = HALF + 8, RZ = LEN / 2 + PITCH.standStart, CR = 15, CZ = LEN / 2;
  const SX = 2 * (RX - CR), SZ = 2 * (RZ - CR), ARC = Math.PI / 2 * CR, AROUND = 2 * SX + 2 * SZ + 4 * ARC;
  function around(s) {
    s = ((s % AROUND) + AROUND) % AROUND;
    const corner = (cx, cz, a) => ({ x: cx + Math.cos(a) * CR, z: CZ + cz + Math.sin(a) * CR, nx: Math.cos(a), nz: Math.sin(a) });
    if (s < SX) return { x: -SX / 2 + s, z: CZ - RZ, nx: 0, nz: -1 }; s -= SX;
    if (s < ARC) return corner(RX - CR, -(RZ - CR), -Math.PI / 2 + s / CR); s -= ARC;
    if (s < SZ) return { x: RX, z: CZ - SZ / 2 + s, nx: 1, nz: 0 }; s -= SZ;
    if (s < ARC) return corner(RX - CR, RZ - CR, s / CR); s -= ARC;
    if (s < SX) return { x: SX / 2 - s, z: CZ + RZ, nx: 0, nz: 1 }; s -= SX;
    if (s < ARC) return corner(-(RX - CR), RZ - CR, Math.PI / 2 + s / CR); s -= ARC;
    if (s < SZ) return { x: -RX, z: CZ + SZ / 2 - s, nx: -1, nz: 0 }; s -= SZ;
    return corner(-(RX - CR), -(RZ - CR), Math.PI + s / CR);
  }
  // Four pieces, so the one behind the camera can be left out.
  const PIECES = {
    near: [-(ARC + 4), SX + ARC + 4], right: [SX + ARC + 4, SX + ARC + SZ - 4],
    far: [SX + ARC + SZ - 4, SX + 3 * ARC + SZ + SX + 4], left: [SX + 3 * ARC + SZ + SX + 4, AROUND - ARC - 4]
  };
  const ROWS = [];
  for (let i = 0; i < 17; i++) ROWS.push({ d: i * 0.84, y: 1.1 + i * 0.84 * PITCH.standSlope, tier: 0 });
  for (let i = 0; i < 13; i++) ROWS.push({ d: 16.6 + i * 0.84, y: 13.4 + i * 0.60, tier: 1 });

  // Pull a flat outline [d, y, colour] along the stand.
  function loft(from, to, outline, colourOf) {
    const n = Math.max(2, Math.ceil((to - from) / 3.4)), pos = [], col = [], idx = [], c = new T.Color();
    for (let i = 0; i <= n; i++) {
      const p = around(from + (to - from) * i / n);
      for (const o of outline) { pos.push(p.x + p.nx * o[0], o[1], p.z + p.nz * o[0]); c.set(colourOf ? colourOf(o, i) : o[2]); col.push(c.r, c.g, c.b); }
    }
    const w = outline.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j += 2) { const a = i * w + j, b = a + w; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function standOutline() {
    const o = [], seat = ['#1d3b54', '#1a3650', '#16304a'], step = '#5b6675';
    o.push([-0.9, 0, '#2a3442'], [-0.9, 1.15, '#2a3442'], [-0.9, 1.15, '#8791a0'], [-0.55, 1.15, '#8791a0']);
    let last = null;
    ROWS.forEach((r, i) => {
      if (last && r.tier !== last.tier) {                 // the wall between the two tiers
        o.push([last.d + 0.84, last.y, '#39424f'], [last.d + 0.84, r.y - 2.2, '#39424f'], [last.d + 0.84, r.y - 2.2, '#10151d'], [r.d - 0.9, r.y - 2.2, '#10151d']);
        o.push([r.d - 0.9, r.y - 2.2, '#222b38'], [r.d - 0.9, r.y + 0.7, '#222b38'], [r.d - 0.9, r.y + 0.7, '#8791a0'], [r.d - 0.6, r.y + 0.7, '#8791a0'], [r.d - 0.6, r.y + 0.7, '#222b38'], [r.d - 0.6, r.y - 0.3, '#222b38']);
      } else if (last) o.push([r.d, last.y, seat[i % 3]], [r.d, r.y, seat[i % 3]]);
      o.push([r.d, r.y, step], [r.d + 0.84, r.y, step]);
      last = r;
    });
    const e = last.d + 0.84;
    o.push([e, last.y, '#2c3644'], [e, 31, '#1a212c']);
    return o;
  }

  function makeRoof(from, to) {
    // Underside, front edge and top.
    return loft(from, to, [[30, 30.4, '#2b3442'], [7.5, 27.2, '#3d4858'], [7.5, 27.2, '#c9d2de'], [7.0, 28.7, '#dfe6ef'], [7.0, 28.7, '#8e99a8'], [30, 32.2, '#6c7787']]);
  }

  // ---------------------------------------------------------------- Crowd
  // One small person: body, head with hair, two arms. aPart: 0 shirt, 1 skin, 2 hair, 3 arm (shirt), 4 hand.
  function fanGeometry(simple) {
    const bits = [];
    // Share corners between triangles.
    const weld = g => {
      const p = g.attributes.position, seen = new Map(), pos = [], idx = [];
      for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(4)).join(); if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(seen.get(k)); }
      const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
    };
    const add = (g, part, arm) => {
      if (!g.index) g = weld(g); else g.deleteAttribute('uv');
      const n = g.attributes.position.count, a = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { a[i * 2] = typeof part === 'function' ? part(g.attributes.position, i) : part; a[i * 2 + 1] = arm || 0; }
      g.setAttribute('aPart', new T.BufferAttribute(a, 2)); bits.push(g);
    };
    const sides = simple ? 4 : 6;
    const body = new T.CylinderGeometry(simple ? 0.225 : 0.205, 0.17, 0.62, sides, 1, true); body.scale(1, 1, 0.66); body.translate(0, 0.62, 0); add(body, 0);
    const top = new T.ConeGeometry(simple ? 0.225 : 0.205, 0.10, sides, 1, true); top.scale(1, 1, 0.66); top.translate(0, 0.98, 0); add(top, 0);
    const head = simple ? new T.OctahedronGeometry(0.135, 0) : new T.IcosahedronGeometry(0.118, 0); head.scale(0.92, 1.12, 1); head.translate(0, 1.13, 0.01);
    add(head, (p, i) => p.getY(i) - p.getZ(i) * 0.6 > 1.15 ? 2 : 1);
    for (const s of [-1, 1]) {
      if (simple) { const a = new T.CylinderGeometry(0.055, 0.05, 0.56, 3, 1, true); a.translate(s * 0.225, 0.60, 0); add(a, 3, s); continue; }
      const up = new T.CylinderGeometry(0.052, 0.045, 0.30, 4, 1, true); up.translate(0, -0.15, 0); up.translate(s * 0.225, 0.88, 0); add(up, 3, s);
      const low = new T.CylinderGeometry(0.045, 0.040, 0.30, 4, 1, false); low.translate(0, -0.43, 0); low.translate(s * 0.225, 0.88, 0); add(low, 4, s);
    }
    return T.mergeGeometries(bits);
  }

  const fanUniforms = { uTime: { value: 0 }, uYou: { value: 0 }, uAi: { value: 0 }, uWave: { value: -100 } };
  function fanMaterial() {
    const m = new T.MeshLambertMaterial({ flatShading: false });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, fanUniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 aPart; attribute vec4 aFan; uniform float uTime, uYou, uAi, uWave; varying vec3 vFan;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float joy = aFan.w < 0.4 ? uYou : aFan.w > 0.6 ? uAi : max(uYou, uAi) * 0.55;
          joy = clamp(joy * (0.55 + aFan.y * 0.75), 0.0, 1.25);
          float ph = aFan.x * 6.2831, beat = uTime * (5.4 + aFan.y * 2.2) + ph;
          // A slow Mexican wave travels around the ground.
          float wave = exp(-pow((aFan.z - uWave) * 0.16, 2.0));
          float lift = max(joy, wave);
          float idle = sin(uTime * (1.1 + aFan.y) + ph);
          if (abs(aPart.y) > 0.5) {
            float raise = lift * (2.55 + 0.35 * sin(beat * 1.3)) + 0.16 + 0.05 * idle + step(0.93, aFan.y) * (1.0 - lift) * (1.1 + 0.4 * sin(uTime * 3.0 + ph));
            float a = -aPart.y * raise, cs = cos(a), sn = sin(a);
            vec2 q = transformed.xy - vec2(aPart.y * 0.205, 0.87);
            // Arms go out to the side, then up.
            transformed.xy = vec2(aPart.y * 0.205, 0.87) + vec2(q.x * cs + q.y * sn, -q.x * sn + q.y * cs);
            transformed.z += 0.10 * (1.0 - lift);
          }
          transformed.y += abs(sin(beat)) * 0.26 * joy + wave * 0.30 - 0.12 * (1.0 - lift);
          transformed.x += 0.035 * idle * (transformed.y);
          vFan = aPart.x < 0.5 || aPart.x > 2.5 && aPart.x < 3.5 ? vec3(-1.0) : aPart.x < 1.5 || aPart.x > 3.5
            ? mix(vec3(0.16, 0.075, 0.042), vec3(0.72, 0.44, 0.30), fract(aFan.x * 7.31)) : mix(vec3(0.012, 0.009, 0.008), vec3(0.23, 0.11, 0.04), pow(fract(aFan.x * 13.7), 2.0));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFan;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vFan.x >= 0.0) diffuseColor.rgb = vFan;');
    };
    return m;
  }

  const PLAIN = ['#2f3b52', '#5a6172', '#8b8f99', '#cfd3da', '#3f4a3c', '#7a5a46', '#26303b', '#b9a78c', '#44617c', '#f0f0ea'];
  function makeFans(geo, mat, from, to, count, tier) {
    const list = [];
    const per = (to - from), seats = ROWS.length, gap = Math.max(0.58, per * seats * 0.93 / count);
    ROWS.forEach(r => {
      if (r.tier !== tier) return;
      for (let s = from + rnd() * gap; s < to; s += gap * (0.86 + rnd() * 0.28)) {
        if (rnd() > 0.95) continue;
        // Leave the stairways free.
        const k = ((s % 17) + 17) % 17; if (k < 1.0) continue;
        list.push([s, r]);
      }
    });
    // In no particular order, so that leaving some out thins the crowd evenly.
    for (let i = list.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
    const mesh = new T.InstancedMesh(geo, mat, list.length), fan = new Float32Array(list.length * 4), shades = new Float32Array(list.length), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color(), sc = new T.Vector3(), po = new T.Vector3();
    list.forEach(([s, r], i) => {
      const p = around(s), d = r.d + 0.40, size = 0.96 + rnd() * 0.16;
      po.set(p.x + p.nx * d, r.y, p.z + p.nz * d); q.setFromAxisAngle(up, Math.atan2(-p.nx, -p.nz) + (rnd() - 0.5) * 0.4);
      m.compose(po, q, sc.set(size, size, size)); mesh.setMatrixAt(i, m);
      // One half of the ground is yours, the other half is theirs.
      const mine = po.x < 0, loyal = rnd() < 0.72;
      const plain = loyal ? '' : PLAIN[(rnd() * PLAIN.length) | 0]; shades[i] = 0.62 + rnd() * 0.38;
      c.set(loyal ? (mine ? PS.KITS.you.shirt : PS.KITS.ai.shirt) : plain).multiplyScalar(shades[i]);
      mesh.setColorAt(i, c);
      fan[i * 4] = rnd(); fan[i * 4 + 1] = rnd(); fan[i * 4 + 2] = ((s % AROUND) + AROUND) % AROUND; fan[i * 4 + 3] = loyal ? (mine ? 0 : 1) : 0.5;
    });
    mesh.geometry = geo.clone(); mesh.geometry.setAttribute('aFan', new T.InstancedBufferAttribute(fan, 4));
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    // Other shirts for the fans of both teams.
    mesh.userData.dress = (you, ai) => { for (let i = 0; i < list.length; i++) { const w = fan[i * 4 + 3]; if (w !== 0.5) mesh.setColorAt(i, c.set(w ? ai : you).multiplyScalar(shades[i])); } mesh.instanceColor.needsUpdate = true; };
    return mesh;
  }

  function makeFlags(from, to, n) {
    const g = new T.PlaneGeometry(1.9, 1.15, 10, 4); g.translate(0.95, 0, 0);
    const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
    mat.onBeforeCompile = s => {
      s.uniforms.uTime = fanUniforms.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFan; uniform float uTime; varying float vWave;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float w = sin(position.x * 3.2 - uTime * 7.0 + aFan.x * 20.0) * position.x * 0.16; vWave = cos(position.x * 3.2 - uTime * 7.0 + aFan.x * 20.0);
          transformed.z += w; transformed.y += sin(uTime * 2.2 + aFan.x * 20.0) * position.x * 0.22;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWave;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.82 + 0.22 * vWave;');
    };
    const mesh = new T.InstancedMesh(g, mat, n), fan = new Float32Array(n * 4), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color(), one = new T.Vector3(1, 1, 1), whose = [];
    for (let i = 0; i < n; i++) {
      const s = lerp(from, to, (i + 0.2 + rnd() * 0.6) / n), r = ROWS[(3 + rnd() * (ROWS.length - 5)) | 0], p = around(s);
      m.compose(new T.Vector3(p.x + p.nx * r.d, r.y + 2.1, p.z + p.nz * r.d), q.setFromAxisAngle(up, Math.atan2(-p.nx, -p.nz) + (rnd() - 0.5) * 0.8), one); mesh.setMatrixAt(i, m);
      const loyal = rnd() < 0.7; whose.push(loyal ? (p.x < 0 ? 0 : 1) : 2); mesh.setColorAt(i, c.set(['you', 'ai'].map(k => PS.KITS[k].shirt).concat('#ffffff')[whose[i]])); fan[i * 4] = rnd();
    }
    mesh.userData.dress = (you, ai) => { whose.forEach((w, i) => mesh.setColorAt(i, c.set([you, ai, '#ffffff'][w]))); mesh.instanceColor.needsUpdate = true; };
    g.setAttribute('aFan', new T.InstancedBufferAttribute(fan, 4)); mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 3;
    return mesh;
  }

  // ---------------------------------------------------------------- Boards and big screens
  const face = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif';
  function makeBoards() {
    const c = document.createElement('canvas'); c.width = 4096; c.height = 96;
    const tex = new T.CanvasTexture(c); tex.wrapS = T.RepeatWrapping; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    // words: texts, or { back, ink, text } or { back, ink, draw(g, x, y, wide) } for a board in its own colours.
    function write(words, back, ink) {
      const g = c.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, 4096, 96); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = 'italic 800 74px ' + face;
      const w = 4096 / words.length;
      words.forEach((t, i) => {
        const own = typeof t === 'object' ? t : null; g.fillStyle = own ? own.back : i % 2 ? ink : back; g.fillRect(i * w, 0, w, 96); g.fillStyle = own ? own.ink : i % 2 ? back : ink;
        if (own && own.draw) { own.draw(g, i * w + w / 2, 48, w); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = 'italic 800 74px ' + face; return; } if (own) t = own.text;
        g.save(); g.translate(i * w + w / 2, 51); const s = Math.min(1, (w - 60) / g.measureText(t).width); g.scale(s, s); g.fillText(t, 0, 0); g.restore();
      });
      tex.needsUpdate = true;
    }
    const mat = new T.MeshBasicMaterial({ map: tex, toneMapped: true, color: '#cfd6dd' }), back = new T.MeshLambertMaterial({ color: '#232a35' });
    const near = new T.Group(), far = new T.Group(), rest = new T.Group(), ribbon = new T.MeshBasicMaterial({ map: tex, color: '#aeb6bf', side: T.DoubleSide });
    const strip = (x0, z0, x1, z1, group) => {
      const l = Math.hypot(x1 - x0, z1 - z0), g = new T.BoxGeometry(l, PITCH.boardHeight, 0.14), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * l / 40);
      const m = new T.Mesh(g, [back, back, back, back, mat, back]);
      m.position.set((x0 + x1) / 2, PITCH.boardHeight / 2, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); group.add(m);
    };
    const b = PITCH.boards, sx = HALF + 5;
    strip(-sx + 2, -b, sx - 2, -b, near); strip(sx, -b + 2, sx, LEN + b - 2, rest); strip(-sx, LEN + b - 2, -sx, -b + 2, rest); strip(sx - 2, LEN + b, -sx + 2, LEN + b, far);
    return { near, far, rest, tex, write, ribbon };
  }

  // The lit ribbon between the two tiers.
  function makeRibbon(from, to, mat) {
    const n = Math.ceil((to - from) / 3.4), pos = [], uv = [], idx = [], d = 15.68;
    for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n, p = around(s); for (const y of [11.7, 13.15]) { pos.push(p.x + p.nx * d, y, p.z + p.nz * d); uv.push(s / 62, y > 12 ? 1 : 0); } }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return new T.Mesh(g, mat);
  }

  function makeScreens() {
    const c = document.createElement('canvas'); c.width = 768; c.height = 384;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new T.MeshBasicMaterial({ map: tex, color: '#e2e6ea' }), frame = new T.MeshLambertMaterial({ color: '#161c26' });
    const one = (z, turn) => {
      const g = new T.Group();
      const box = new T.Mesh(new T.BoxGeometry(15.4, 8.1, 0.7), frame), panel = new T.Mesh(new T.PlaneGeometry(14.6, 7.3), mat);
      panel.position.z = 0.37; g.add(box, panel); g.position.set(0, 23.4, z); g.rotation.y = turn; g.rotation.x = turn ? -0.0 : 0.0; return g;
    };
    function draw(s) {
      const g = c.getContext('2d'); g.fillStyle = '#0b1420'; g.fillRect(0, 0, 768, 384);
      g.fillStyle = '#132234'; for (let y = 0; y < 384; y += 6) g.fillRect(0, y, 768, 2);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (s.big) {
        g.fillStyle = s.colour || '#d4f01e'; let z = 230; g.font = `italic 800 ${z}px ` + face;
        while (g.measureText(s.big).width > 700 && z > 60) { z -= 8; g.font = `italic 800 ${z}px ` + face; }
        g.fillText(s.big, 384, 200);
      } else {
        const [l, r] = s.colours || ['#d4f01e', '#e8274b']; g.fillStyle = l; g.fillRect(24, 40, 14, 220); g.fillStyle = r; g.fillRect(730, 40, 14, 220);
        g.fillStyle = '#ffffff'; g.font = 'italic 800 74px ' + face; g.fillText(s.left, 200, 82); g.fillText(s.right, 568, 82);
        g.font = 'italic 800 190px ' + face; g.fillText(String(s.a), 200, 200); g.fillText(String(s.b), 568, 200); g.fillStyle = '#6f8093'; g.fillText('-', 384, 190);
        g.fillStyle = '#9fb0c2'; g.font = 'italic 800 52px ' + face; g.fillText(s.foot || '', 384, 336);
      }
      tex.needsUpdate = true;
    }
    return { near: one(-PITCH.standStart - 8.5, 0), far: one(LEN + PITCH.standStart + 8.5, Math.PI), draw };
  }

  // ---------------------------------------------------------------- Lights and sky
  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(240,246,255,0.75)'); r.addColorStop(0.35, 'rgba(200,220,255,0.18)'); r.addColorStop(1, 'rgba(180,205,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  }
  function makeFloodlights(from, to, glow) {
    const group = new T.Group(), lamps = [], n = Math.max(2, Math.round((to - from) / 11));
    const g = new T.BoxGeometry(4.6, 0.85, 0.3), m = new T.MeshBasicMaterial({ color: new T.Color(3.2, 3.3, 3.5) });
    const mesh = new T.InstancedMesh(g, m, n), q = new T.Quaternion(), e = new T.Euler(), mt = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const p = around(from + (to - from) * (i + 0.5) / n), x = p.x + p.nx * 6.9, z = p.z + p.nz * 6.9;
      e.set(0.5, Math.atan2(-p.nx, -p.nz), 0, 'YXZ'); mt.compose(new T.Vector3(x, 27.75, z), q.setFromEuler(e), one); mesh.setMatrixAt(i, mt); lamps.push(x - p.nx * 0.4, 27.7, z - p.nz * 0.4);
    }
    mesh.computeBoundingSphere(); group.add(mesh);
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(lamps, 3));
    const pts = new T.Points(pg, new T.PointsMaterial({ map: glow, size: 15, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#cfe0ff', opacity: 0.62, fog: false }));
    group.add(pts);
    return group;
  }

  const SKY = `
    vec3 skyColour(vec3 d) {
      float h = clamp(d.y, -0.1, 1.0), west = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(-0.28, 0.0, 1.0)))), 1.6);
      vec3 top = vec3(0.020, 0.055, 0.185), mid = vec3(0.105, 0.150, 0.360), low = mix(vec3(0.260, 0.215, 0.400), vec3(1.30, 0.50, 0.20), west);
      vec3 c = mix(low, mid, smoothstep(0.02, 0.36, h)); c = mix(c, top, smoothstep(0.28, 0.85, h));
      c += vec3(1.2, 0.42, 0.10) * west * exp(-h * 9.0) * 0.8;
      return c;
    }`;
  function makeSky() {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; ${NOISE} ${SKY}
        void main() {
          vec3 d = normalize(vD), c = skyColour(d);
          if (d.y > 0.02) {
            vec2 p = d.xz / (d.y + 0.18) * 1.6; float n = noise2(p) * 0.5 + noise2(p * 2.1 + 3.0) * 0.28 + noise2(p * 4.3 + 9.0) * 0.14 + noise2(p * 9.1) * 0.08;
            float cloud = smoothstep(0.50, 0.78, n) * smoothstep(0.02, 0.22, d.y);
            c = mix(c, c * 1.35 + vec3(0.18, 0.09, 0.10) * smoothstep(0.7, 0.1, d.y), cloud * 0.75);
            float star = step(0.9975, hash21(floor(d.xz / (d.y + 0.3) * 190.0))); c += star * 0.55 * smoothstep(0.45, 0.8, d.y) * (1.0 - cloud);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const mesh = new T.Mesh(new T.SphereGeometry(400, 32, 20), m); mesh.position.set(0, 0, CZ); mesh.frustumCulled = false; mesh.renderOrder = -10;
    return mesh;
  }

  // Reflections for the ball, posts and boots: the sky plus a ring of lights.
  function makeReflections(renderer) {
    const s = new T.Scene(), sky = makeSky(); sky.position.set(0, 0, 0); sky.scale.setScalar(0.1); s.add(sky);
    const lamp = new T.MeshBasicMaterial({ color: new T.Color(14, 14.5, 15.5) });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, m = new T.Mesh(new T.BoxGeometry(3.4, 0.9, 0.2), lamp); m.position.set(Math.cos(a) * 14, 8.5, Math.sin(a) * 14); m.lookAt(0, 0, 0); s.add(m); }
    const ring = new T.Mesh(new T.CylinderGeometry(15, 13, 6, 24, 1, true), new T.MeshBasicMaterial({ color: '#2b3646', side: T.BackSide })); ring.position.y = 3; s.add(ring);
    const ground = new T.Mesh(new T.CircleGeometry(15, 24), new T.MeshBasicMaterial({ color: '#1c4a1c' })); ground.rotation.x = -Math.PI / 2; s.add(ground);
    const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, 0.02).texture; p.dispose();
    return t;
  }

  function makeCornerFlags() {
    const g = new T.Group(), pole = new T.MeshStandardMaterial({ color: '#f4f4ee', roughness: 0.5 }), cloth = new T.MeshLambertMaterial({ color: '#d4f01e', side: T.DoubleSide });
    for (const x of [-HALF, HALF]) for (const z of [0, LEN]) {
      const p = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.5, 8), pole); p.position.set(x, 0.75, z); g.add(p);
      const f = new T.Mesh(new T.PlaneGeometry(0.44, 0.32), cloth); f.position.set(x + 0.22, 1.32, z); g.add(f);
    }
    g.userData.cloth = cloth; return g;
  }

  // ---------------------------------------------------------------- Put it together
  function create(renderer, quality) {
    const group = new T.Group(), pieces = {};
    const pitch = makePitch(); group.add(pitch);
    const corners = makeCornerFlags(); group.add(makeSky(), corners);
    const standMat = new T.MeshLambertMaterial({ vertexColors: true }), roofMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const fanGeo = fanGeometry(false), fanFar = fanGeometry(true), fanMat = fanMaterial(), glow = glowTexture(), outline = standOutline();
    const share = { near: 0.40, far: 0.22, left: 0.19, right: 0.19 };
    const boards = makeBoards();
    for (const name of Object.keys(PIECES)) {
      const [a, b] = PIECES[name], g = new T.Group();
      g.add(new T.Mesh(loft(a, b, outline), standMat), new T.Mesh(makeRoof(a, b), roofMat), makeFans(name === 'near' ? fanGeo : fanFar, fanMat, a, b, quality.fans * share[name], 0), makeFans(fanFar, fanMat, a, b, quality.fans * share[name], 1), makeRibbon(a, b, boards.ribbon), makeFlags(a, b, name === 'near' ? 14 : 8), makeFloodlights(a, b, glow));
      pieces[name] = g; group.add(g);
    }
    const screens = makeScreens();
    pieces.near.add(boards.near, screens.near); pieces.far.add(boards.far, screens.far); group.add(boards.rest);

    const state = { you: 0, ai: 0, wave: -100 };
    const HOME = ['PENALTY SHOOT-OUT 3D', 'DIVE WHERE YOU SWIPE', 'KEEP YOUR EYE ON THE BALL', 'PICK YOUR SPOT', 'BEND IT', 'FROM ANY DISTANCE'];
    boards.write(HOME, '#0d1826', '#d4f01e');
    return {
      group, pitch, pieces, screens, reflections: makeReflections(renderer),
      // The end behind the camera is hidden when the camera stands inside it.
      showNear(on) { pieces.near.visible = on; },
      showFar(on) { pieces.far.visible = on; },
      // The colours of both sets of fans; without them it is you against the AI again.
      dress(you, ai) { you = you || PS.KITS.you.shirt; ai = ai || PS.KITS.ai.shirt; group.traverse(o => { if (o.userData.dress) o.userData.dress(you, ai); }); corners.userData.cloth.color.set(you); },
      boards(words, back, ink) { boards.write(words || HOME, back || '#0d1826', ink || '#d4f01e'); },
      cheer(who, amount) { state[who] = Math.max(state[who], amount); },
      wave() { state.wave = -20; },
      // A smaller crowd for slower devices. share: 0 to 1.
      crowd(share) { group.traverse(o => { if (o.isInstancedMesh && o.count > 100) { o.userData.all = o.userData.all || o.count; o.count = Math.round(o.userData.all * share); } }); },
      update(dt) {
        fanUniforms.uTime.value += dt;
        for (const k of ['you', 'ai']) state[k] *= Math.exp(-dt * 0.42);
        fanUniforms.uYou.value += (state.you - fanUniforms.uYou.value) * Math.min(1, dt * 6); fanUniforms.uAi.value += (state.ai - fanUniforms.uAi.value) * Math.min(1, dt * 6);
        if (state.wave > -50) { state.wave += dt * 46; if (state.wave > AROUND + 30) state.wave = -100; }
        fanUniforms.uWave.value = state.wave;
        boards.tex.offset.x = (boards.tex.offset.x + dt * 0.012) % 1;
      }
    };
  }

  PS.stadium = { create, glowTexture };
})(window);
