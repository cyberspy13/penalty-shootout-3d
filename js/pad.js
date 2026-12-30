// Controls for a match: a stick that appears where you put your thumb, two buttons, keys, and swipes to dive when you are in goal.
(function (root) {
  const PS = root.PS = root.PS || {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'shoot', KeyL: 'shoot', KeyX: 'pass', KeyK: 'pass', Enter: 'pass', Escape: 'menu' };
  const FULL = 0.85;                     // hold a button this many seconds for full power

  // el: { stick, pass, shoot }. on: { touch(), press(name), release(name, power), swipe(dx, dy, pace, last), key(name, held), menu() }
  function create(canvas, el, on) {
    const held = new Set(), pad = { active: false, keeper: false, x: 0, y: 0, sprint: false, hold: '', held }, down = {}; let since = 0;      // down: when each button went down
    let stick = null, swipe = null;      // the finger on the stick and the finger that swipes
    const size = () => Math.min(innerWidth, innerHeight), reach = () => clamp(size() * 0.13, 42, 74);

    function show() {
      const s = el.stick; s.hidden = !stick; if (!stick) return; const r = reach();
      s.style.width = s.style.height = r * 2 + 'px'; s.style.transform = `translate(${stick.x0 - r}px, ${stick.y0 - r}px)`; s.classList.toggle('sprint', pad.sprint);
      s.firstElementChild.style.transform = `translate(${stick.x - stick.x0}px, ${stick.y - stick.y0}px)`;
    }
    function read() {
      let x = 0, y = 0; pad.sprint = false;
      if (stick) {
        const r = reach(); let dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = hyp(dx, dy);
        // The ring comes along when the thumb goes far outside it, so turning round stays quick.
        if (d > r * 1.75) { stick.x0 += dx / d * (d - r * 1.75); stick.y0 += dy / d * (d - r * 1.75); dx = stick.x - stick.x0; dy = stick.y - stick.y0; d = r * 1.75; }
        if (d > r * 0.16) { const k = Math.min(1, d / r / 0.8) / d; x = dx * k; y = -dy * k; } pad.sprint = d > r * 1.12;
      }
      const kx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), ky = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      if (kx || ky) { const l = hyp(kx, ky); x = kx / l; y = ky / l; } if (held.has('sprint')) pad.sprint = true; pad.x = x; pad.y = y; show();
    }

    // ---- Fingers and mouse on the pitch ----
    canvas.addEventListener('pointerdown', e => {
      if (!pad.active || (e.pointerType === 'mouse' && e.button !== 0)) return; const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
      const mouse = e.pointerType === 'mouse', left = e.clientX < innerWidth * (pad.keeper ? 0.42 : 0.6); on.touch();
      if (pad.keeper && (mouse || !left)) { if (!swipe) swipe = p; } else if (!stick && left) { stick = p; read(); }
    });
    canvas.addEventListener('pointermove', e => {
      if (stick && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; read(); }
      else if (swipe && e.pointerId === swipe.id) swiped(e, false);
    });
    // A swipe counts as soon as the finger has clearly moved, and can be corrected for a moment.
    function swiped(e, last) {
      const s = swipe, dx = e.clientX - s.x0, dy = e.clientY - s.y0, l = hyp(dx, dy), n = size(), pace = l / n / Math.max(0.02, (e.timeStamp - s.t) / 1000);
      if (!s.used && l < n * (last ? 0.035 : 0.09)) { if (e.timeStamp - s.t > 320) { s.x0 = e.clientX; s.y0 = e.clientY; s.t = e.timeStamp; } return; }
      s.used = Math.max(s.used || 0, pace); on.swipe(dx, dy, s.used, last);
    }
    const end = e => {
      if (stick && e.pointerId === stick.id) { stick = null; read(); }
      if (swipe && e.pointerId === swipe.id) { if (e.type === 'pointerup' && pad.active) swiped(e, true); swipe = null; }
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, end);

    // ---- Buttons ----
    function press(name) { if (!pad.active || down[name]) return; down[name] = performance.now(); pad.hold = name; el[name].classList.add('down'); on.touch(); on.press(name); }
    function release(name) { if (!down[name]) return; const k = clamp((performance.now() - down[name]) / 1000 / FULL, 0, 1); down[name] = 0; if (pad.hold === name) pad.hold = ''; el[name].classList.remove('down'); if (pad.active) on.release(name, k); }
    for (const name of ['pass', 'shoot']) {
      const b = el[name]; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } press(name); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => release(name)); b.addEventListener('contextmenu', e => e.preventDefault());
      for (const n of ['touchstart', 'touchend']) b.addEventListener(n, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    }

    // ---- Keys ----
    root.addEventListener('keydown', e => {
      const n = KEYS[e.code]; if (!n || !pad.active || e.timeStamp < since || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopImmediatePropagation(); if (held.has(n)) return; held.add(n);      // not for the penalties
      if (n === 'menu') { on.menu(); return; } if (n === 'pass' || n === 'shoot') press(n); else { on.touch(); read(); on.key(n, held); }
    });
    root.addEventListener('keyup', e => { const n = KEYS[e.code]; if (!n || !held.has(n)) return; held.delete(n); if (n === 'pass' || n === 'shoot') release(n); else read(); });
    function reset() { held.clear(); stick = swipe = null; for (const n of ['pass', 'shoot']) { down[n] = 0; el[n].classList.remove('down'); } pad.hold = ''; read(); }
    root.addEventListener('blur', reset);

    return Object.assign(pad, {
      reset,
      // Listen or not. The key that opened the menu must not close it again.
      on(yes) { reset(); pad.active = yes; since = performance.now(); },
      // 0 to 1 while a button is held.
      charge() { return pad.hold && down[pad.hold] ? clamp((performance.now() - down[pad.hold]) / 1000 / FULL, 0, 1) : 0; }
    });
  }

  PS.pad = { create, FULL };
})(window);
