// Fingers, mouse and keyboard. Collects a path of points and hands it to the game.
(function (root) {
  const PS = root.PS = root.PS || {};

  // on: { down(point), move(point, path), up(point, path), cancel(), key(name, pressed) }
  function listen(canvas, on) {
    let id = null, path = [];
    const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp || performance.now(), touch: e.pointerType === 'touch' }; };

    canvas.addEventListener('pointerdown', e => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      id = e.pointerId;
      try { canvas.setPointerCapture(id); } catch (err) { /* the pointer may already be gone */ }
      path = [at(e)]; on.down(path[0]);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      // Fast swipes report several positions at once; keep them all for the curve.
      const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const c of all.length ? all : [e]) { const p = at(c), l = path[path.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) >= 1.5) path.push(p); }
      if (path.length > 400) path.splice(1, 1);
      on.move(at(e), path);
    });
    canvas.addEventListener('pointerup', e => {
      if (e.pointerId !== id) return;
      id = null; const p = at(e), l = path[path.length - 1];
      if (Math.hypot(p.x - l.x, p.y - l.y) >= 1.5) path.push(p);
      on.up(p, path);
    });
    const stop = e => { if (e.pointerId === id) { id = null; on.cancel(); } };
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('lostpointercapture', stop);

    // Stop the browser from scrolling, zooming or going back a page when you swipe on the pitch.
    for (const n of ['touchstart', 'touchmove', 'touchend']) canvas.addEventListener(n, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault());
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    const NAMES = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'go', Enter: 'go', Escape: 'menu' };
    const held = new Set();
    root.addEventListener('keydown', e => {
      const n = NAMES[e.code]; if (!n || e.ctrlKey || e.metaKey || e.altKey) return;
      // Leave the keys alone while a button or slider is in use.
      const el = document.activeElement;
      if (n !== 'menu' && el && el !== document.body && el !== canvas) return;
      e.preventDefault(); if (held.has(n)) return; held.add(n); on.key(n, true, held);
    });
    root.addEventListener('keyup', e => { const n = NAMES[e.code]; if (!n || !held.has(n)) return; held.delete(n); on.key(n, false, held); });
    root.addEventListener('blur', () => { for (const n of [...held]) { held.delete(n); } });
    return { held, busy: () => id !== null };
  }

  PS.input = { listen };
})(window);
