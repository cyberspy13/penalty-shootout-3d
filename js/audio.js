// All sounds are made on the fly; there are no audio files.
(function (root) {
  const PS = root.PS = root.PS || {};
  let ctx = null, out = null, noise = null, on = true, bed = null, swell = null;

  function start() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    try { ctx = new AC(); } catch (e) { return; }
    out = ctx.createGain(); out.gain.value = on ? 0.9 : 0;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5; out.connect(limit); limit.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.92 + w * 0.08; d[i] = w * 0.45 + b * 1.6; }
    ctx.resume().catch(() => {});
    crowd();
  }
  const ready = () => ctx && on && ctx.state === 'running';

  function filter(type, f, q) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || 0.7; return n; }
  function hiss(t, seconds, nodes, peak, attack) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = noise; s.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    let last = s; for (const n of nodes) { last.connect(n); last = n; } last.connect(g); g.connect(out);
    s.start(t, Math.random() * 2); s.stop(t + seconds + 0.05); return g;
  }
  function tone(t, from, to, seconds, peak, type) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds); o.connect(g); g.connect(out); o.start(t); o.stop(t + seconds + 0.02);
  }

  // The murmur of a full ground, slowly breathing.
  function crowd() {
    bed = ctx.createGain(); bed.gain.value = 0.12; bed.connect(out);
    for (const [f, q, v, pace] of [[420, 0.5, 1, 0.07], [900, 0.7, 0.55, 0.11], [1900, 0.8, 0.16, 0.17]]) {
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3;
      const g = ctx.createGain(); g.gain.value = v; const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = pace; lg.gain.value = v * 0.35; l.connect(lg); lg.connect(g.gain); l.start();
      const b = filter('bandpass', f, q); s.connect(b); b.connect(g); g.connect(bed); s.start(0, Math.random() * 2);
    }
    swell = ctx.createGain(); swell.gain.value = 0; swell.connect(out);
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); const b = filter('bandpass', 640, 0.9); s.connect(b); b.connect(swell);
  }

  // Many voices on one vowel. up > 0 is a cheer, up < 0 a groan.
  function voices(seconds, power, up, vowel) {
    const t = ctx.currentTime, mix = ctx.createGain(); mix.gain.setValueAtTime(0.0001, t); mix.gain.linearRampToValueAtTime(power, t + 0.16); mix.gain.setValueAtTime(power, t + seconds * 0.35); mix.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    const a = filter('bandpass', vowel[0], 3.2), b = filter('bandpass', vowel[1], 4), bg = ctx.createGain(); bg.gain.value = 0.5; a.connect(mix); b.connect(bg); bg.connect(mix); mix.connect(out);
    for (let i = 0; i < 16; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = (i % 3 ? 135 : 245) * (0.82 + Math.random() * 0.5); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (1 + up * 0.16), t + 0.3 + Math.random() * 0.2); o.frequency.linearRampToValueAtTime(f * (1 - 0.10 - Math.random() * 0.12), t + seconds);
      g.gain.value = 0.16; o.connect(g); g.connect(a); g.connect(b); o.start(t + Math.random() * 0.12); o.stop(t + seconds + 0.1);
    }
  }

  const A = {
    start,
    get on() { return on; },
    set(value) { on = value; if (out) out.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.03); },
    sleep(yes) { if (!ctx) return; if (yes) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); },
    // Anticipation before a kick, 0 to 1.
    tension(v) { if (ready()) { swell.gain.setTargetAtTime(v * 0.30, ctx.currentTime, 0.25); } },
    kick(p) { if (!ready()) return; const t = ctx.currentTime; tone(t, 175, 46, 0.13, 0.75 + p * 0.25); hiss(t, 0.05, [filter('bandpass', 1500 + p * 700, 0.8)], 0.55 + p * 0.3); },
    glove(p) { if (!ready()) return; const t = ctx.currentTime; tone(t, 130, 60, 0.10, 0.55); hiss(t, 0.09, [filter('bandpass', 1050, 0.9)], 0.75 + p * 0.3); hiss(t + 0.012, 0.05, [filter('highpass', 2600)], 0.22); },
    body() { if (!ready()) return; const t = ctx.currentTime; tone(t, 110, 44, 0.16, 0.8); hiss(t, 0.09, [filter('lowpass', 700)], 0.5); },
    thud() { if (!ready()) return; const t = ctx.currentTime; tone(t, 82, 36, 0.17, 0.6); hiss(t, 0.16, [filter('lowpass', 520)], 0.4); },
    post(p) { if (!ready()) return; const t = ctx.currentTime, v = 0.16 + p * 0.16; for (const [f, s, g] of [[415, 0.9, 1], [1080, 0.75, 0.8], [2015, 0.5, 0.45], [3190, 0.32, 0.25]]) tone(t, f, f * 0.995, s, v * g); hiss(t, 0.03, [filter('highpass', 1800)], 0.4); },
    net(p) { if (!ready()) return; const t = ctx.currentTime; hiss(t, 0.34, [filter('bandpass', 3300, 0.7)], 0.24 + p * 0.22, 0.02); hiss(t + 0.03, 0.22, [filter('highpass', 5200)], 0.12, 0.03); },
    bounce(p) { if (!ready()) return; tone(ctx.currentTime, 145, 62, 0.07, Math.min(0.4, 0.08 + p * 0.05)); },
    // A light tap of the foot, and a slide over the grass.
    touch(v) { if (!ready()) return; const t = ctx.currentTime; tone(t, 150, 70, 0.06, 0.16 * v); hiss(t, 0.03, [filter('bandpass', 1300, 0.8)], 0.10 * v); },
    slide(v) { if (!ready()) return; hiss(ctx.currentTime, 0.42, [filter('bandpass', 950, 0.6)], 0.30 * v, 0.05); },
    whistle(long) {
      if (!ready()) return; const t = ctx.currentTime, len = long ? 0.62 : 0.30, g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.02); g.gain.setValueAtTime(0.13, t + len - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      l.frequency.value = 36; lg.gain.value = 95; l.connect(lg); l.start(t); l.stop(t + len);
      for (const f of [2330, 2760]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; lg.connect(o.frequency); o.connect(g); o.start(t); o.stop(t + len); }
      g.connect(out);
    },
    // amount 0 to 1
    cheer(amount) {
      if (!ready()) return; const t = ctx.currentTime, s = 2.6 + amount * 2.2, f = filter('bandpass', 720, 0.55);
      f.frequency.setValueAtTime(620, t); f.frequency.linearRampToValueAtTime(1180, t + 0.5); f.frequency.linearRampToValueAtTime(760, t + s);
      hiss(t, s, [f], 0.85 * (0.5 + amount * 0.5), 0.14); hiss(t, s * 0.8, [filter('bandpass', 2300, 0.7)], 0.13 * amount, 0.25); voices(s * 0.9, 0.75 * amount, 1, [760, 1220]);
    },
    groan(amount) {
      if (!ready()) return; const t = ctx.currentTime, f = filter('bandpass', 560, 0.8); f.frequency.linearRampToValueAtTime(380, t + 1.3);
      hiss(t, 1.7, [f], 0.5 * amount, 0.10); voices(1.5, 0.75 * amount, -1, [430, 820]);
    },
    click() { if (!ready()) return; tone(ctx.currentTime, 620, 420, 0.045, 0.16, 'triangle'); },
    tick() { if (!ready()) return; tone(ctx.currentTime, 980, 900, 0.022, 0.07, 'triangle'); }
  };
  PS.audio = A;
})(window);
