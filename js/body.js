// Builds the footballers. Each body part is described as a blend of simple solids (a "distance
// field"), turned into a smooth mesh, and tied to a skeleton so it bends like a person.
(function (root) {
  const PS = root.PS = root.PS || {}, T = root.THREE;

  // ---- Skeleton, standing with arms out (metres, facing +z, left side is +x) ----
  const JOINTS = {
    hips: [0, 0.98, 0], spine: [0, 1.10, -0.005], chest: [0, 1.27, -0.01], neck: [0, 1.53, -0.015], head: [0, 1.62, 0],
    clavL: [0.035, 1.465, -0.01], armL: [0.185, 1.465, -0.01], foreL: [0.475, 1.465, -0.01], handL: [0.735, 1.465, -0.01], fingL: [0.83, 1.465, -0.008],
    thighL: [0.095, 0.93, 0], shinL: [0.1, 0.50, 0.005], footL: [0.1, 0.085, -0.01], toeL: [0.105, 0.03, 0.12]
  };
  const PARENT = {
    spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
    clavL: 'chest', armL: 'clavL', foreL: 'armL', handL: 'foreL', fingL: 'handL',
    thighL: 'hips', shinL: 'thighL', footL: 'shinL', toeL: 'footL'
  };
  for (const k of Object.keys(JOINTS)) {
    if (!k.endsWith('L')) continue;
    const r = k.slice(0, -1) + 'R', p = JOINTS[k];
    JOINTS[r] = [-p[0], p[1], p[2]];
    PARENT[r] = PARENT[k].endsWith('L') ? PARENT[k].slice(0, -1) + 'R' : PARENT[k];
  }
  const BONES = Object.keys(JOINTS), INDEX = {};
  BONES.forEach((b, i) => { INDEX[b] = i; });

  // Each part has its own colour slot in the kit.
  const PART = { skin: 0, hair: 1, shirt: 2, shorts: 3, sock: 4, boot: 5, sole: 6, glove: 7, eye: 8, iris: 9, lip: 10, trim: 11 };
  const ROUGH = [0.62, 0.8, 0.82, 0.8, 0.86, 0.32, 0.5, 0.6, 0.18, 0.12, 0.5, 0.8];

  // ---- Solids ----
  const sqrt = Math.sqrt, abs = Math.abs, min = Math.min, max = Math.max;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const blend = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const carve = (a, b, k) => -blend(-a, -b, k);

  function egg(x, y, z, cx, cy, cz, rx, ry, rz) {
    const px = x - cx, py = y - cy, pz = z - cz;
    const ax = px / rx, ay = py / ry, az = pz / rz, bx = ax / rx, by = ay / ry, bz = az / rz;
    const k0 = sqrt(ax * ax + ay * ay + az * az), k1 = sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  }
  function limb(x, y, z, ax, ay, az, bx, by, bz, r1, r2) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    const t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
    const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t;
    return sqrt(dx * dx + dy * dy + dz * dz) - (r1 + (r2 - r1) * t);
  }
  const ball = (x, y, z, cx, cy, cz, r) => sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) - r;
  function slab(x, y, z, cx, cy, cz, hx, hy, hz, r) {
    const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
    const ox = max(qx, 0), oy = max(qy, 0), oz = max(qz, 0);
    return sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, qy, qz), 0) - r;
  }

  // Cross-sections of the trunk: height, half width, half depth, centre.
  const TRUNK = [
    [0.80, 0.150, 0.112, -0.008], [0.88, 0.163, 0.124, -0.010], [0.96, 0.163, 0.122, -0.008], [1.04, 0.152, 0.108, -0.002],
    [1.12, 0.147, 0.101, 0.002], [1.20, 0.155, 0.107, 0.002], [1.28, 0.170, 0.117, 0.000], [1.36, 0.183, 0.121, -0.005],
    [1.42, 0.180, 0.112, -0.010], [1.47, 0.142, 0.092, -0.013], [1.51, 0.082, 0.070, -0.014], [1.55, 0.060, 0.058, -0.012], [1.62, 0.054, 0.054, -0.008]
  ];
  function trunk(x, y, z, grow) {
    let i = 0;
    while (i < TRUNK.length - 2 && y > TRUNK[i + 1][0]) i++;
    const a = TRUNK[i], b = TRUNK[i + 1];
    let k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); k = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
    const w = a[1] + (b[1] - a[1]) * k + grow, d = a[2] + (b[2] - a[2]) * k + grow, c = a[3] + (b[3] - a[3]) * k;
    const u = abs(x) / w, v = abs(z - c) / d;
    const r = Math.pow(Math.pow(u, 2.35) + Math.pow(v, 2.35), 1 / 2.35);
    return (r - 1) * min(w, d);
  }

  // Slow ripples that make cloth look like cloth.
  function folds(x, y, z, amount) {
    return amount * (Math.sin(y * 31 + Math.sin(x * 17 + z * 9) * 1.7 + x * 11) * 0.6 + Math.sin(y * 17 - x * 26 + z * 21) * 0.4);
  }

  // ---- Clothes and skin (left side only where the two sides match) ----
  function shirt(longSleeves) {
    const end = longSleeves ? 0.712 : 0.375;
    return (x, y, z) => {
      const ax = abs(x);
      const loose = 1 - smooth(0.92, 1.16, y);
      let d = trunk(x, y, z, 0.013 + 0.030 * loose);
      if (y < 1.12) d = blend(d, ball(ax, y, z, 0.066, 0.915, -0.050, 0.094), 0.06);
      d = blend(d, limb(ax, y, z, 0.09, 1.452, -0.012, 0.187, 1.462, -0.012, 0.066, 0.074), 0.05);
      const arm = longSleeves
        ? min(limb(ax, y, z, 0.19, 1.464, -0.01, 0.475, 1.465, -0.01, 0.073, 0.055), limb(ax, y, z, 0.475, 1.465, -0.01, 0.73, 1.465, -0.01, 0.055, 0.041))
        : limb(ax, y, z, 0.19, 1.464, -0.01, 0.39, 1.462, -0.01, 0.073, 0.074);
      d = blend(d, arm, 0.045);
      d += folds(ax, y, z, y < 1.2 ? 0.0042 : 0.0026);
      d = carve(d, 0.838 - y + 0.12 * ax * ax * 5, 0.012);          // hem
      d = carve(d, ax - end, 0.01);                              // cuffs
      return carve(d, y - 1.512 + z * 0.34 - 1.4 * max(0, ax - 0.092), 0.008);               // neck
    };
  }
  const collar = (x, y, z) => {
    const yy = y - 1.513 + z * 0.34, r = sqrt(x * x * 0.80 + (z + 0.012) * (z + 0.012)) - 0.0715;
    return sqrt(r * r + yy * yy * 0.42) - 0.0088;
  };
  const cuff = (at, r) => (x, y, z) => {
    const q = sqrt((y - 1.4635) * (y - 1.4635) + (z + 0.01) * (z + 0.01)) - r;
    const w = x - at;
    return sqrt(q * q + w * w) - 0.0085;
  };
  const shorts = (x, y, z) => {
    const ax = abs(x);
    let d = carve(trunk(x, y, z, 0.006), 0.86 - y, 0.05);
    d = blend(d, egg(x, y, z, 0, 0.885, -0.004, 0.145, 0.095, 0.112), 0.05);
    d = blend(d, limb(ax, y, z, 0.088, 0.93, -0.004, 0.116, 0.63, 0.004, 0.104, 0.108), 0.045);
    d = blend(d, ball(ax, y, z, 0.068, 0.905, -0.050, 0.076), 0.05);
    d += folds(ax, y, z, 0.0042);
    d = carve(d, 0.632 + 0.02 * (ax - 0.1) * 5 - y, 0.012);
    return carve(d, y - 0.985, 0.01);
  };
  function legShape(x, y, z, grow) {
    let d = limb(x, y, z, 0.092, 0.92, 0, 0.100, 0.52, 0.006, 0.084, 0.055);
    d = blend(d, egg(x, y, z, 0.105, 0.70, 0.030, 0.060, 0.155, 0.050), 0.04);
    d = blend(d, egg(x, y, z, 0.098, 0.73, -0.030, 0.052, 0.14, 0.048), 0.04);
    d = blend(d, ball(x, y, z, 0.100, 0.500, 0.016, 0.050), 0.035);
    d = blend(d, limb(x, y, z, 0.100, 0.49, 0.002, 0.100, 0.10, -0.010, 0.047, 0.035), 0.03);
    d = blend(d, egg(x, y, z, 0.104, 0.365, -0.030, 0.050, 0.105, 0.044), 0.04);
    return d - grow;
  }
  const leg = (x, y, z) => carve(legShape(x, y, z, 0), 0.425 - y, 0.008);
  const sock = (x, y, z) => {
    const d = legShape(x, y, z, 0.0065 + 0.0045 * smooth(0.405, 0.432, y));
    return carve(d, max(y - 0.462, 0.07 - y), 0.007);
  };
  const boot = (x, y, z) => {
    let d = egg(x, y, z, 0.100, 0.056, -0.050, 0.037, 0.046, 0.043);
    d = blend(d, limb(x, y, z, 0.100, 0.108, -0.014, 0.100, 0.060, -0.010, 0.0425, 0.044), 0.03);
    d = blend(d, limb(x, y, z, 0.101, 0.066, 0.005, 0.106, 0.046, 0.115, 0.040, 0.034), 0.03);
    d = blend(d, egg(x, y, z, 0.107, 0.043, 0.112, 0.047, 0.031, 0.060), 0.03);
    d = blend(d, egg(x, y, z, 0.105, 0.040, 0.160, 0.037, 0.024, 0.040), 0.025);
    d = carve(d, 0.024 - y, 0.006);
    return carve(d, y - 0.128 + (z + 0.014) * 0.25, 0.008);
  };
  const sole = (x, y, z) => {
    let d = limb(x, 0, z, 0.100, 0, -0.050, 0.103, 0, 0.03, 0.037, 0.035);
    d = blend(d, limb(x, 0, z, 0.104, 0, 0.06, 0.106, 0, 0.145, 0.040, 0.040), 0.05);
    return carve(d, max(y - 0.029, 0.011 - y), 0.004);
  };
  const armShape = (x, y, z) => {
    let d = limb(x, y, z, 0.20, 1.465, -0.01, 0.475, 1.465, -0.01, 0.050, 0.039);
    d = blend(d, egg(x, y, z, 0.325, 1.472, 0.004, 0.090, 0.044, 0.045), 0.03);
    d = blend(d, limb(x, y, z, 0.475, 1.465, -0.01, 0.735, 1.465, -0.01, 0.040, 0.0265), 0.03);
    return blend(d, egg(x, y, z, 0.545, 1.465, -0.008, 0.085, 0.041, 0.042), 0.03);
  };
  const arm = (x, y, z) => carve(armShape(x, y, z), max(0.30 - x, x - 0.742), 0.004);
  const hand = (x, y, z) => {
    let d = slab(x, y, z, 0.784, 1.464, -0.006, 0.046, 0.0145, 0.040, 0.013);
    d = blend(d, limb(x, y, z, 0.72, 1.465, -0.01, 0.76, 1.465, -0.008, 0.0265, 0.024), 0.02);
    for (let i = 0; i < 4; i++) {
      const s = (i - 1.5) * 0.0195, long = [0.080, 0.092, 0.088, 0.070][3 - i];
      d = blend(d, limb(x, y, z, 0.823, 1.465, -0.006 + s, 0.823 + long, 1.462, -0.006 + s * 1.12, 0.0098, 0.0082), 0.007);
    }
    return blend(d, limb(x, y, z, 0.765, 1.462, 0.026, 0.822, 1.457, 0.062, 0.0125, 0.0095), 0.012);
  };
  const glove = (x, y, z) => {
    let d = slab(x, y, z, 0.790, 1.465, -0.006, 0.056, 0.026, 0.056, 0.022);
    d = blend(d, limb(x, y, z, 0.70, 1.465, -0.01, 0.755, 1.465, -0.008, 0.046, 0.040), 0.02);
    for (let i = 0; i < 4; i++) {
      const s = (i - 1.5) * 0.0285, long = [0.098, 0.112, 0.108, 0.086][3 - i];
      d = blend(d, limb(x, y, z, 0.832, 1.466, -0.006 + s, 0.832 + long, 1.462, -0.006 + s * 1.14, 0.0165, 0.0145), 0.007);
    }
    d = blend(d, limb(x, y, z, 0.765, 1.462, 0.036, 0.838, 1.456, 0.086, 0.019, 0.0155), 0.014);
    return carve(d, 0.692 - x, 0.006);
  };
  const strap = (x, y, z) => {
    const q = sqrt((y - 1.465) * (y - 1.465) + (z + 0.01) * (z + 0.01));
    return carve(q - 0.0485, abs(x - 0.722) - 0.016, 0.006);
  };

  function skull(x, y, z) {
    const ax = abs(x);
    let d = egg(x, y, z, 0, 1.770, -0.014, 0.0795, 0.086, 0.099);
    d = blend(d, egg(x, y, z, 0, 1.694, 0.022, 0.0585, 0.076, 0.068), 0.045);
    d = blend(d, egg(x, y, z, 0, 1.640, 0.062, 0.026, 0.019, 0.022), 0.035);
    d = blend(d, ball(ax, y, z, 0.044, 1.702, 0.050, 0.024), 0.03);
    d = blend(d, limb(x, y, z, 0, 1.742, 0.084, 0, 1.704, 0.104, 0.0085, 0.0145), 0.016);
    d = blend(d, ball(ax, y, z, 0.0125, 1.701, 0.094, 0.0085), 0.010);
    d = blend(d, limb(ax, y, z, 0.012, 1.754, 0.079, 0.045, 1.756, 0.064, 0.013, 0.011), 0.022);
    d = blend(d, ball(ax, y, z, 0.046, 1.668, 0.022, 0.021), 0.03);
    d = carve(d, -egg(ax, y, z, 0.031, 1.731, 0.094, 0.0185, 0.0125, 0.0155), 0.014);
    const lips = blend(limb(ax, y, z, 0, 1.6715, 0.084, 0.019, 1.6705, 0.076, 0.0065, 0.004), limb(ax, y, z, 0, 1.662, 0.083, 0.016, 1.6635, 0.076, 0.0068, 0.004), 0.004);
    d = blend(d, lips, 0.008);
    return d;
  }
  const head = (x, y, z) => {
    const ax = abs(x);
    let d = skull(x, y, z);
    d = blend(d, limb(x, y, z, 0, 1.44, -0.020, 0, 1.68, -0.022, 0.058, 0.046), 0.022);
    d = blend(d, limb(ax, y, z, 0.014, 1.51, 0.022, 0.044, 1.67, -0.022, 0.014, 0.015), 0.022);
    const ear = carve(egg(ax, y, z, 0.083, 1.722, -0.008, 0.0125, 0.032, 0.021), -egg(ax, y, z, 0.094, 1.724, -0.004, 0.009, 0.020, 0.012), 0.006);
    d = blend(d, ear, 0.008);
    return carve(d, 1.452 - y, 0.01);
  };

  // ---- Hair, worn on the head bone so it can be swapped ----
  const HAIR = {
    short: (x, y, z) => {
      const d = egg(x, y, z, 0, 1.774, -0.016, 0.0885, 0.0935, 0.1085) + 0.0016 * Math.sin(x * 160 + z * 60) * Math.sin(z * 130 + y * 90);
      return carve(d, 1.742 + 0.80 * z - 0.10 * smooth(0.03, 0.085, abs(x)) * smooth(-0.02, 0.05, z) * 0.35 - y, 0.012);
    },
    fade: (x, y, z) => {
      let d = egg(x, y, z, 0, 1.772, -0.015, 0.0825, 0.0895, 0.1025);
      d = carve(d, 1.748 + 0.82 * z - y, 0.008);
      const top = carve(slab(x, y, z, 0, 1.838, -0.012, 0.066, 0.036, 0.088, 0.03) + 0.0022 * Math.sin(x * 210) * Math.sin(z * 210) * Math.sin(y * 190), 1.80 + 0.12 * z - y, 0.012);
      return blend(d, top, 0.012);
    },
    afro: (x, y, z) => {
      const lump = 0.0045 * (Math.sin(x * 105) * Math.sin(y * 112 + 1) * Math.sin(z * 98 + 2) + 0.5 * Math.sin(x * 190 + 2) * Math.sin(y * 180) * Math.sin(z * 200));
      const d = egg(x, y, z, 0, 1.800, -0.024, 0.132, 0.122, 0.132) + lump;
      return carve(d, 1.752 + 0.95 * z - y, 0.02);
    },
    swept: (x, y, z) => {
      let d = egg(x, y, z, 0, 1.776, -0.018, 0.0895, 0.094, 0.110);
      d = carve(d, 1.738 + 0.80 * z - y, 0.012);
      const wave = 0.0035 * Math.sin(x * 120 + z * 40 + 2 * Math.sin(z * 34));
      const quiff = egg(x - 0.012, y, z, 0, 1.846, 0.026, 0.074, 0.036, 0.074) + wave;
      return blend(d + wave * 0.7, quiff, 0.03);
    }
  };

  // Rough outline of the whole body, used to darken creases and armpits.
  function outline(x, y, z) {
    const ax = abs(x);
    let d = trunk(x, y, z, 0.008);
    if (y < 0.8) d = max(d, 0.8 - y);
    d = min(d, limb(ax, y, z, 0.19, 1.464, -0.01, 0.74, 1.465, -0.01, 0.062, 0.03));
    if (y < 1.0) d = min(d, legShape(ax, y, z, 0.006), limb(ax, y, z, 0.09, 0.93, 0, 0.114, 0.66, 0, 0.1, 0.1));
    if (y > 1.4) d = min(d, egg(x, y, z, 0, 1.735, 0, 0.08, 0.115, 0.098));
    if (y < 0.16) d = min(d, limb(ax, y, z, 0.1, 0.05, -0.05, 0.106, 0.045, 0.14, 0.04, 0.035));
    return d;
  }

  // ---- Solid to mesh ("surface nets": one point per cell the surface passes through) ----
  function toMesh(f, box, cell) {
    const [x0, y0, z0, x1, y1, z1] = box;
    const nx = Math.ceil((x1 - x0) / cell) + 2, ny = Math.ceil((y1 - y0) / cell) + 2, nz = Math.ceil((z1 - z0) / cell) + 2;
    const ox = x0 - cell * 0.5, oy = y0 - cell * 0.5, oz = z0 - cell * 0.5;
    const val = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1);
    const at = (i, j, k) => i + nx * (j + ny * k), pos = [], tri = [], c = new Float32Array(8);
    // Look at blocks first: a block whose middle is far from the surface needs no detail.
    const S = 4, reach = cell * S * 1.15;
    for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
      const m = f(ox + (i + 1.5) * cell, oy + (j + 1.5) * cell, oz + (k + 1.5) * cell), near = abs(m) < reach;
      for (let c2 = k; c2 < min(k + S, nz); c2++) for (let b2 = j; b2 < min(j + S, ny); b2++) for (let a2 = i; a2 < min(i + S, nx); a2++) {
        val[at(a2, b2, c2)] = near ? f(ox + a2 * cell, oy + b2 * cell, oz + c2 * cell) : m;
      }
    }
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let q = 0; q < 8; q++) { c[q] = val[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (let q = 0; q < 8; q++) for (let axis = 0; axis < 3; axis++) {
        const o = q | 1 << axis;
        if (o === q || (c[q] < 0) === (c[o] < 0)) continue;
        const t = c[q] / (c[q] - c[o]);
        sx += (q & 1) + (axis === 0 ? t : 0); sy += (q >> 1 & 1) + (axis === 1 ? t : 0); sz += (q >> 2) + (axis === 2 ? t : 0); m++;
      }
      id[at(i, j, k)] = pos.length / 3;
      pos.push(ox + (i + sx / m) * cell, oy + (j + sy / m) * cell, oz + (k + sz / m) * cell);
    }
    const face = (a, b, d, e, flip) => { if (flip) tri.push(a, d, b, b, d, e); else tri.push(a, b, d, b, e, d); };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = val[at(i, j, k)] < 0;
      if (j && k && v !== (val[at(i + 1, j, k)] < 0)) face(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !v);
      if (i && k && v !== (val[at(i, j + 1, k)] < 0)) face(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], v);
      if (i && j && v !== (val[at(i, j, k + 1)] < 0)) face(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !v);
    }
    // Slide every point onto the true surface and read off its normal.
    const e = cell * 0.35, nor = new Float32Array(pos.length);
    for (let p = 0; p < pos.length; p += 3) {
      for (let pass = 0; pass < 2; pass++) {
        const x = pos[p], y = pos[p + 1], z = pos[p + 2];
        const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
        const g = sqrt(gx * gx + gy * gy + gz * gz) || 1;
        if (pass === 1) { nor[p] = gx / g; nor[p + 1] = gy / g; nor[p + 2] = gz / g; break; }
        const move = clamp(f(x, y, z) / (g / (2 * e)), -cell * 0.5, cell * 0.5);
        pos[p] -= gx / g * move; pos[p + 1] -= gy / g * move; pos[p + 2] -= gz / g * move;
      }
    }
    return { pos, nor, tri };
  }

  // ---- Which bones move which points ----
  const W = {
    trunk(x, y, z, add) {
      const ax = abs(x), S = x >= 0 ? 'L' : 'R';
      const up = max(smooth(1.29, 1.43, y), smooth(0.20, 0.27, ax) * smooth(1.10, 1.28, y));
      const armAll = smooth(0.125, 0.235, ax) * up;
      const fore = smooth(0.415, 0.535, ax), hnd = smooth(0.71, 0.76, ax);
      const clav = (1 - armAll) * smooth(0.04, 0.14, ax) * smooth(1.35, 1.46, y) * 0.8;
      add('arm' + S, armAll * (1 - fore)); add('fore' + S, armAll * fore * (1 - hnd)); add('hand' + S, armAll * fore * hnd);
      add('clav' + S, clav);
      const rest = 1 - armAll - clav;
      const spine = smooth(1.0, 1.15, y), chest = smooth(1.14, 1.33, y), neck = smooth(1.50, 1.57, y);
      const low = rest * (1 - spine), t = 1 - smooth(0.83, 1.0, y), l = smooth(-0.035, 0.035, x);
      add('hips', low * (1 - t)); add('thighL', low * t * l); add('thighR', low * t * (1 - l)); add('spine', rest * spine * (1 - chest)); add('chest', rest * chest * (1 - neck)); add('neck', rest * neck);
    },
    shorts(x, y, z, add) {
      const t = 1 - smooth(0.83, 1.0, y), l = smooth(-0.035, 0.035, x);
      add('hips', 1 - t); add('thighL', t * l); add('thighR', t * (1 - l));
    },
    leg(x, y, z, add) {
      const t = 1 - smooth(0.83, 1.0, y), s = 1 - smooth(0.44, 0.56, y), f = 1 - smooth(0.06, 0.125, y);
      add('hips', 1 - t); add('thighL', t * (1 - s)); add('shinL', s * (1 - f)); add('footL', s * f);
    },
    boot(x, y, z, add) {
      const toe = smooth(0.075, 0.13, z), up = smooth(0.095, 0.14, y) * 0.55;
      add('toeL', toe); add('footL', (1 - toe) * (1 - up)); add('shinL', (1 - toe) * up);
    },
    arm(x, y, z, add) {
      const fore = smooth(0.42, 0.53, x), hnd = smooth(0.71, 0.76, x);
      add('armL', 1 - fore); add('foreL', fore * (1 - hnd)); add('handL', fore * hnd);
    },
    hand(x, y, z, add) {
      const hnd = smooth(0.70, 0.75, x), fing = smooth(0.815, 0.85, x) * (1 - smooth(0.045, 0.06, z) * smooth(0.90, 0.86, x));
      add('foreL', 1 - hnd); add('handL', hnd * (1 - fing)); add('fingL', hnd * fing);
    },
    head(x, y, z, add) {
      const h = y + max(0, z - 0.02) * 1.3;
      const neck = smooth(1.49, 1.56, h), hd = smooth(1.575, 1.655, h);
      add('chest', 1 - neck); add('neck', neck * (1 - hd)); add('head', neck * hd);
    }
  };

  // Collects the pieces into one mesh.
  function Pieces() {
    const pos = [], nor = [], info = [], si = [], sw = [], tri = [];
    const names = [], amounts = [];
    const add = (bone, w) => { if (w > 0.002) { names.push(bone); amounts.push(w); } };
    const OTHER = BONES.map(b => INDEX[b.endsWith('L') ? b.slice(0, -1) + 'R' : b]);
    function point(x, y, z, nx, ny, nz, part, weigh) {
      let shade = 0;
      for (let i = 1; i <= 4; i++) { const h = 0.026 * i; shade += max(0, h - max(0, outline(x + nx * h, y + ny * h, z + nz * h))) / h * [0, 0.34, 0.28, 0.22, 0.16][i]; }
      names.length = 0; amounts.length = 0;
      weigh(x, y, z, add);
      while (names.length > 4) {                       // a point follows four bones at most
        let least = 0;
        for (let i = 1; i < amounts.length; i++) if (amounts[i] < amounts[least]) least = i;
        names.splice(least, 1); amounts.splice(least, 1);
      }
      let sum = 0; for (let i = 0; i < amounts.length; i++) sum += amounts[i];
      for (let i = 0; i < 4; i++) { const has = i < names.length; si.push(has ? INDEX[names[i]] : 0); sw.push(has ? amounts[i] / sum : 0); }
      pos.push(x, y, z); nor.push(nx, ny, nz);
      info.push(part, 1 - clamp(shade, 0, 0.92));
    }
    function pointAcross(i) {
      pos.push(-pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nor.push(-nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
      info.push(info[i * 2], info[i * 2 + 1]);
      for (let q = 0; q < 4; q++) { si.push(OTHER[si[i * 4 + q]]); sw.push(sw[i * 4 + q]); }
    }
    function mesh(m, part, weigh, both) {
      const first = pos.length / 3;
      for (const mirrored of both ? [false, true] : [false]) {
        const base = pos.length / 3;
        for (let p = 0; p < m.pos.length; p += 3) {
          if (mirrored) pointAcross(first + p / 3);
          else point(m.pos[p], m.pos[p + 1], m.pos[p + 2], m.nor[p], m.nor[p + 1], m.nor[p + 2], part, weigh);
        }
        for (let t = 0; t < m.tri.length; t += 3) {
          if (mirrored) tri.push(base + m.tri[t], base + m.tri[t + 2], base + m.tri[t + 1]);
          else tri.push(base + m.tri[t], base + m.tri[t + 1], base + m.tri[t + 2]);
        }
      }
    }
    // Small extras such as eyes and studs.
    function add3(geo, matrix, part, bone, both) {
      const g = geo.clone().applyMatrix4(matrix), p = g.attributes.position, n = g.attributes.normal;
      const idx = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
      mesh({ pos: Array.from(p.array), nor: Array.from(n.array), tri: idx }, part, (x, y, z, a) => a(bone, 1), both);
    }
    function build() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('aInfo', new T.Float32BufferAttribute(info, 2));
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
      g.setIndex(tri);
      return g;
    }
    return { mesh, add3, build };
  }

  const place = (x, y, z, rx, ry, rz, sx, sy, sz) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));

  const made = {};
  // coarse = 1 for full detail; bigger numbers use fewer triangles. plain: without eyes and studs, for players far away.
  function geometry(keeper, coarse, plain) {
    const key = keeper + ':' + coarse + (plain ? 'p' : '');
    if (made[key]) return made[key];
    const c = coarse, B = Pieces();
    B.mesh(toMesh(shirt(keeper), keeper ? [-0.74, 0.84, -0.17, 0.74, 1.56, 0.17] : [-0.40, 0.84, -0.17, 0.40, 1.56, 0.17], 0.0145 * c), PART.shirt, W.trunk);
    B.mesh(toMesh(collar, [-0.105, 1.46, -0.11, 0.105, 1.57, 0.085], 0.0075 * c), PART.trim, W.trunk);
    B.mesh(toMesh(shorts, [-0.25, 0.61, -0.18, 0.25, 1.05, 0.15], 0.0145 * c), PART.shorts, W.shorts);
    B.mesh(toMesh(leg, [0.0, 0.41, -0.10, 0.2, 0.86, 0.12], 0.0125 * c), PART.skin, W.leg, true);
    B.mesh(toMesh(sock, [0.03, 0.06, -0.1, 0.18, 0.48, 0.09], 0.0115 * c), PART.sock, W.leg, true);
    B.mesh(toMesh(boot, [0.04, 0.015, -0.11, 0.17, 0.15, 0.215], 0.0085 * c), PART.boot, W.boot, true);
    B.mesh(toMesh(sole, [0.04, 0.0, -0.11, 0.17, 0.04, 0.205], 0.0082 * c), PART.sole, W.boot, true);
    B.mesh(toMesh(head, [-0.11, 1.44, -0.13, 0.11, 1.87, 0.135], 0.0078 * c), PART.skin, W.head);
    if (keeper) {
      B.mesh(toMesh(glove, [0.68, 1.41, -0.09, 0.97, 1.52, 0.12], 0.0075 * c), PART.glove, W.hand, true);
      B.mesh(toMesh(strap, [0.695, 1.405, -0.07, 0.75, 1.525, 0.05], 0.0085 * c), PART.trim, W.hand, true);
    } else {
      B.mesh(toMesh(cuff(0.372, 0.0745), [0.355, 1.37, -0.1, 0.39, 1.56, 0.08], 0.0085 * c), PART.trim, W.arm, true);
      B.mesh(toMesh(arm, [0.29, 1.40, -0.07, 0.75, 1.53, 0.06], 0.0115 * c), PART.skin, W.arm, true);
      B.mesh(toMesh(hand, [0.71, 1.42, -0.06, 0.94, 1.51, 0.085], 0.0062 * c), PART.skin, W.hand, true);
      B.mesh(toMesh(cuff(0.722, 0.0285), [0.70, 1.42, -0.06, 0.745, 1.51, 0.04], 0.0075 * c), PART.trim, W.hand, true);
    }
    if (plain) return made[key] = B.build();
    const bead = new T.SphereGeometry(1, 14, 10), stud = new T.CylinderGeometry(0.0052, 0.0072, 0.013, 7);
    const lid = new T.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
    B.add3(bead, place(0.0308, 1.7305, 0.0692, 0, 0, 0, 0.0142, 0.0135, 0.0138), PART.eye, 'head', true);
    B.add3(bead, place(0.0302, 1.7300, 0.0786, 0, 0.05, 0, 0.0068, 0.0070, 0.0052), PART.iris, 'head', true);
    B.add3(lid, place(0.0308, 1.7308, 0.0688, -0.42, 0.10, -0.10, 0.0158, 0.0152, 0.0158), PART.skin, 'head', true);
    B.add3(lid, place(0.0308, 1.7300, 0.0686, Math.PI + 0.62, 0.10, 0, 0.0155, 0.0148, 0.0154), PART.skin, 'head', true);
    B.add3(bead, place(0.0325, 1.7535, 0.0872, 0.15, 0.42, -0.08, 0.0185, 0.0042, 0.0050), PART.hair, 'head', true);
    B.add3(bead, place(0, 1.6666, 0.0885, 0, 0, 0, 0.0185, 0.0021, 0.0036), PART.lip, 'head', false);
    B.add3(bead, place(0.0185, 1.6674, 0.0830, 0, 0.7, 0.35, 0.0050, 0.0018, 0.0030), PART.lip, 'head', true);
    for (const [x, z] of [[0.082, -0.066], [0.118, -0.066], [0.080, 0.07], [0.132, 0.072], [0.086, 0.12], [0.130, 0.12], [0.106, 0.158]]) {
      B.add3(stud, place(x, 0.006, z), PART.sole, z > 0.1 ? 'toeL' : 'footL', true);
    }
    return made[key] = B.build();
  }

  const hairMade = {};
  function hairGeometry(style, coarse) {
    const key = style + ':' + coarse;
    if (hairMade[key]) return hairMade[key];
    const big = style === 'afro' ? 0.155 : 0.115;
    const m = toMesh(HAIR[style], [-big, 1.60, -big - 0.045, big, 1.94, 0.125], (style === 'afro' ? 0.011 : 0.0088) * coarse);
    const g = new T.BufferGeometry(), h = JOINTS.head;
    g.setAttribute('position', new T.Float32BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(m.nor, 3));
    g.setIndex(m.tri);
    g.translate(-h[0], -h[1], -h[2]);
    return hairMade[key] = g;
  }

  // ---- Shirt printing: big number and name on the back, small number on the chest ----
  function printTexture() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const t = new T.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = T.NoColorSpace;
    return { canvas: c, texture: t };
  }
  function print(p, name, number) {
    const g = p.canvas.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const face = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif';
    g.font = 'italic 800 250px ' + face; g.fillText(String(number), 250, 316);
    let size = 84; g.font = 'italic 800 ' + size + 'px ' + face;
    while (g.measureText(name).width > 290 && size > 30) { size -= 4; g.font = 'italic 800 ' + size + 'px ' + face; }
    g.fillText(name, 256, 130);
    g.font = 'italic 800 104px ' + face; g.fillText(String(number), 768 - 78, 170);
    // A small ball badge on the other side of the chest.
    g.beginPath(); g.arc(768 + 84, 168, 36, 0, 7); g.fill();
    g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; g.lineTo(852 + 15 * Math.cos(a), 168 + 15 * Math.sin(a)); }
    g.fill(); g.strokeStyle = '#000'; g.lineWidth = 5;
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; g.beginPath(); g.moveTo(852 + 15 * Math.cos(a), 168 + 15 * Math.sin(a)); g.lineTo(852 + 34 * Math.cos(a), 168 + 34 * Math.sin(a)); g.stroke(); }
    p.texture.needsUpdate = true;
  }

  const VERTEX_IN = `
    attribute vec2 aInfo;
    varying float vPart; varying float vShade; varying vec3 vRest; varying vec3 vRestN;
  `;
  // Club shirts: the whole front is a picture (see badges.js), the back has a number, and some have three stripes on the shoulders.
  const CLUB = PS.PRINT, n = v => v.toFixed(4);
  const PAINT = `
    int part = int(vPart + 0.5);
    vec3 kit = uKit[part];
    vec3 picture = texture2D(uFront, vec2(vRest.x / ${n(CLUB.front.half * 2)} + 0.5, (vRest.y - ${n(CLUB.front.low)}) / ${n(CLUB.front.high - CLUB.front.low)})).rgb;
    if (uClub > 0.5 && (part == 2 || part == 3)) {
      float ax = abs(vRest.x);
      if (vRestN.z > 0.0) { if (ax < ${n(CLUB.front.half - 0.001)} && (part == 2 ? vRest.y > 0.90 : vRest.y < 0.80)) kit = picture; }
      else if (part == 2) {
        float ink = texture2D(uPrint, vec2(0.5 - vRest.x / ${n(CLUB.back.half * 2)}, (vRest.y - ${n(CLUB.back.low)}) / ${n(CLUB.back.high - CLUB.back.low)})).r;
        kit = mix(kit, uInk, smoothstep(0.35, 0.65, ink) * step(ax, ${n(CLUB.back.half - 0.002)}) * step(${n(CLUB.back.low + 0.002)}, vRest.y) * step(vRest.y, ${n(CLUB.back.high - 0.002)}));
      }
      if (part == 2) {
        float across = abs(vRest.z + 0.010), bar = min(across, abs(across - 0.0235));
        kit = mix(kit, uInk, uBars * smoothstep(0.0078, 0.0056, bar) * smoothstep(0.25, 0.45, vRestN.y) * smoothstep(0.100, 0.104, ax) * step(1.40, vRest.y));
      }
    } else if (part == 2) {
      bool front = vRestN.z > 0.0;
      float ax = abs(vRest.x);
      // Pinstripes on the body, plain shoulders.
      float stripe = smoothstep(0.30, 0.42, abs(fract(vRest.x * 13.0 + 0.5) - 0.5)) * step(ax, 0.166);
      kit = mix(kit, uKit2, stripe * uStripes);
      vec2 uv = vec2((front ? 0.75 + vRest.x * 1.22 : 0.25 - vRest.x * 1.22), (vRest.y - 0.93) / 0.60);
      float ink = texture2D(uPrint, uv).r * step(ax, 0.185) * step(0.0, uv.y) * step(uv.y, 1.0);
      kit = mix(kit, uInk, smoothstep(0.35, 0.65, ink));
    } else if (part == 7) {
      kit = mix(kit, uPalm, smoothstep(0.1, 0.5, -vRestN.y));
    } else if (part == 5) {
      // A flash along the side of the boot.
      float flash = smoothstep(0.006, 0.003, abs(vRest.y - 0.052 - (vRest.z - 0.03) * 0.28)) * step(abs(vRest.z - 0.04), 0.045);
      kit = mix(kit, uKit[6], flash);
    } else if (part == 4) {
      kit = mix(kit, uKit[11], step(0.424, vRest.y) * step(vRest.y, 0.447));
    }
    diffuseColor.rgb *= kit * mix(0.42, 1.0, vShade);
  `;

  const BLANK = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); BLANK.needsUpdate = true;
  const fronts = new Map();
  function frontTexture(kit) {
    const c = PS.badges.front(kit); if (fronts.has(c)) return fronts.get(c);
    const t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; fronts.set(c, t); return t;
  }

  function kitMaterial(printing) {
    const u = {
      uKit: { value: Array.from({ length: 12 }, () => new T.Color()) }, uKit2: { value: new T.Color() }, uInk: { value: new T.Color() },
      uPalm: { value: new T.Color() }, uStripes: { value: 1 }, uPrint: { value: printing.texture }, uFront: { value: BLANK }, uClub: { value: 0 }, uBars: { value: 0 }, uRough: { value: ROUGH }
    };
    const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.userData.u = u;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERTEX_IN)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPart = aInfo.x; vShade = aInfo.y; vRest = position; vRestN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vPart; varying float vShade; varying vec3 vRest; varying vec3 vRestN;
        uniform vec3 uKit[12]; uniform vec3 uKit2; uniform vec3 uInk; uniform vec3 uPalm; uniform float uStripes; uniform float uRough[12], uClub, uBars; uniform sampler2D uPrint, uFront;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uRough[part];');
    };
    return m;
  }

  // ---- A player: mesh, bones and kit ----
  function createPlayer(options) {
    const o = Object.assign({ keeper: false, coarse: 1, far: 0 }, options);     // far: how coarse the players in the distance are, 0 for always in full
    const bones = BONES.map(n => { const b = new T.Bone(); b.name = n; return b; });
    BONES.forEach((n, i) => {
      const p = PARENT[n], a = JOINTS[n], b = p ? JOINTS[p] : [0, 0, 0];
      bones[i].position.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (p) bones[INDEX[p]].add(bones[i]);
    });
    const printing = printTexture(), material = kitMaterial(printing);
    const mesh = new T.SkinnedMesh(geometry(o.keeper, o.coarse), material);
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(bones));
    mesh.receiveShadow = true; mesh.frustumCulled = false;
    // A rougher copy on the same bones casts the shadow; nobody can tell and it is much cheaper.
    const caster = new T.SkinnedMesh(geometry(o.keeper, o.far || 2.3, !!o.far), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    caster.bind(mesh.skeleton, mesh.bindMatrix); caster.castShadow = true; caster.frustumCulled = false; mesh.add(caster);
    const hairMaterial = new T.MeshStandardMaterial({ roughness: 0.72 });
    hairMaterial.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHair;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHair = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHair;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float strand = sin(vHair.x * 620.0 + sin(vHair.z * 60.0) * 3.0) * 0.5 + sin(vHair.x * 1130.0 + vHair.z * 170.0 + vHair.y * 90.0) * 0.5;
          diffuseColor.rgb *= 0.86 + 0.20 * strand * smoothstep(3.0, 0.4, fwidth(vHair.x * 620.0));`);
    };
    const hair = new T.Mesh(hairGeometry('short', o.coarse), hairMaterial);
    hair.castShadow = true; hair.frustumCulled = false;
    bones[INDEX.head].add(hair);
    const group = new T.Group(); group.add(mesh);
    bones[INDEX.head].scale.setScalar(1.07); bones[INDEX.head].position.y -= 0.016; bones[INDEX.neck].position.y -= 0.006;

    let style = 'short', fine = true;
    // Close by with all the detail, or simpler for the far side of the pitch.
    function detail(near) { if (near === fine || !o.far) return; fine = near; mesh.geometry = geometry(o.keeper, near ? o.coarse : o.far, !near); hair.geometry = hairGeometry(style, near ? o.coarse : o.far); }
    function dress(kit, who) {
      const u = material.userData.u, k = u.uKit.value;
      const set = (part, hex) => k[PART[part]].set(hex);
      set('skin', who.skin); set('hair', who.hair); set('shirt', kit.shirt); set('shorts', kit.shorts); set('sock', kit.socks);
      set('boot', who.boots || kit.boots); set('sole', '#d9dde6'); set('glove', kit.glove); set('eye', '#f3f1ec'); set('iris', '#20140e'); set('trim', kit.trim);
      k[PART.lip].set(who.skin).multiplyScalar(0.42);
      u.uKit2.value.set(kit.shirt2); u.uInk.value.set(kit.print); u.uPalm.value.set(kit.palm); u.uStripes.value = kit.shirt === kit.shirt2 ? 0 : 1;
      hairMaterial.color.set(who.hair);
      style = who.style; hair.geometry = hairGeometry(style, fine ? o.coarse : o.far);
      u.uClub.value = kit.club ? 1 : 0; u.uFront.value = kit.club ? frontTexture(kit) : BLANK; u.uBars.value = kit.club && PS.CLUBS[kit.club].maker === 'adidas' ? 1 : 0;
      const name = who.name || '', number = who.number === undefined ? '' : who.number;
      if (kit.club) { printing.texture.dispose(); PS.badges.back(printing.canvas, name, number); printing.texture.needsUpdate = true; return; }
      print(printing, name, number);
      // The font may arrive a moment after the first drawing.
      if (document.fonts && document.fonts.load) document.fonts.load('italic 800 80px "Barlow Condensed"').then(() => print(printing, name, number)).catch(() => {});
    }
    return { group, mesh, bones, hair, caster, dress, detail, keeper: o.keeper };
  }

  PS.body = { JOINTS, PARENT, BONES, INDEX, PART, createPlayer, geometry, hairGeometry };
})(typeof window === 'undefined' ? globalThis : window);
