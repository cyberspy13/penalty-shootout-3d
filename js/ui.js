// Buttons, menus and messages on top of the 3D view.
(function (root) {
  const PS = root.PS = root.PS || {};
  const $ = id => document.getElementById(id);
  const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.500l3.500 3.500L13 4.500"/></svg>', CROSS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

  // The ball on the slider, drawn once and used from the style sheet.
  function footballImage() {
    const p = (r, a) => (16 + r * Math.sin(a)).toFixed(1) + ' ' + (16 - r * Math.cos(a)).toFixed(1), turn = Math.PI * 0.4;
    const five = Array.from({ length: 5 }, (_, i) => p(5.6, i * turn)).join('L'), seams = Array.from({ length: 5 }, (_, i) => `M${p(5.6, i * turn)}L${p(11, i * turn)}`).join('');
    const edge = Array.from({ length: 5 }, (_, i) => `M${p(11, i * turn)}L${p(14.6, i * turn - 0.34)}A15 15 0 0 1 ${p(14.6, i * turn + 0.34)}Z`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15.500" fill="#fbfbf6" stroke="#1a2430"/><path d="M${five}Z${edge}" fill="#1a2430"/><path d="${seams}" stroke="#1a2430" stroke-width="1.300" fill="none"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  // One picker for the menu and one for the match; both show the same distance.
  function distancePicker(box, n, change) {
    const D = PS.DISTANCE, id = 'distance-' + n;
    // The map is drawn in metres: the goal on the left, 35 m on the right.
    box.innerHTML = `<div class="head"><label for="${id}">Shooting distance</label><output for="${id}"></output></div>
      <div class="map"><svg viewBox="-2.600 -4 39 8" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#f2f6ec" stroke-width="2" >
        <path vector-effect="non-scaling-stroke" d="M0-4V4M5.500-4V4M16.500-4V4"/><path vector-effect="non-scaling-stroke" d="M19.300-4Q21 0 19.300 4"/>
        <path vector-effect="non-scaling-stroke" stroke-width="3" d="M0-2.900H-1.700V2.900H0"/><path vector-effect="non-scaling-stroke" stroke-width="1" opacity=".6" d="M-1.100-2.900V2.900M-.5-2.900V2.900M-1.700-1.400H0M-1.700 0H0M-1.700 1.400H0"/></g>
        <ellipse cx="11" cy="0" rx=".34" ry=".5" fill="#f2f6ec"/></svg>
        <input id="${id}" type="range" min="${D.min}" max="${D.max}" step="${D.step}"></div>`;
    const input = box.querySelector('input'), out = box.querySelector('output');
    let before = null;
    input.addEventListener('input', () => {
      let v = +input.value;
      // The two famous distances are easy to hit.
      for (const s of [11, 16.5]) if (before !== null && Math.abs(v - s) <= 0.5 && Math.abs(before - s) > 0.5) v = s;
      before = v; change(v);
    });
    return v => {
      input.value = v; const text = PS.distanceText(v);
      out.innerHTML = `<b>${text}</b> ${PS.distanceName(v)}`; input.setAttribute('aria-valuetext', `${text}, ${PS.distanceName(v)}`);
    };
  }
  PS.distanceText = d => (Number.isInteger(d) ? d : d.toFixed(1)) + ' m';

  const HOW = {
    keeper: { swipe: 'Swipe where you want to dive as the ball is kicked. Swipe diagonally to reach the corners.', tap: 'Tap the part of the goal you want to dive to as the ball is kicked.' },
    taker: { swipe: 'Swipe from the ball to where you want it to go. Faster means harder. Curve your swipe to bend it.', tap: 'Press on the goal to aim, hold to build up power, let go to shoot.' }
  };

  function init(settings, on) {
    document.documentElement.style.setProperty('--football', footballImage());
    const menu = $('menu'), hud = $('hud'), sheet = $('sheet'), result = $('result'), note = $('note'), tip = $('tip');
    const keys = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
    const pickers = [...document.querySelectorAll('[data-distance]')].map((b, i) => distancePicker(b, i, v => { on.change('distance', v); showDistance(v); }));
    function showDistance(v) { for (const p of pickers) p(v); $('distance-now').textContent = PS.distanceText(v); }
    function showHow() { $('how').textContent = HOW[settings.role][settings.controls] + (keys ? settings.role === 'keeper' ? ' The arrow keys work too.' : ' Or aim with the arrow keys and hold space.' : ''); }

    for (const name of ['role', 'controls', 'level']) for (const r of menu.elements[name]) {
      r.checked = r.value === settings[name];
      r.addEventListener('change', () => { if (r.checked) { on.change(name, r.value); showHow(); } });
    }
    menu.addEventListener('submit', e => { e.preventDefault(); on.play(); });
    $('carry-on').addEventListener('click', on.carryOn);
    $('to-menu').addEventListener('click', on.menu);
    $('to-distance').addEventListener('click', on.openDistance);
    $('sheet-done').addEventListener('click', on.closeDistance);
    $('again').addEventListener('click', on.play);
    $('change').addEventListener('click', on.menu);
    $('sound').addEventListener('click', () => on.change('sound', !settings.sound));
    showDistance(settings.distance); showHow();

    let noteTimer = 0;
    // Buttons must not keep the focus, or the arrow keys would stop working for play.
    const letGo = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); };
    const U = {
      menu(show, canCarryOn) { menu.hidden = !show; $('carry-on').hidden = !canCarryOn; $('play').textContent = canCarryOn ? 'New round' : 'Play'; $('play').classList.toggle('main', !canCarryOn); if (show) { hud.hidden = sheet.hidden = result.hidden = true; for (const n of ['role', 'controls', 'level']) for (const r of menu.elements[n]) r.checked = r.value === settings[n]; showDistance(settings.distance); showHow(); } else letGo(); },
      hud(show, role) { hud.hidden = !show; if (show) { $('say').className = role; letGo(); sheet.hidden = result.hidden = true; } },
      sheet(show) { sheet.hidden = !show; hud.hidden = show; if (show) sheet.querySelector('input').focus({ preventScroll: true }); else letGo(); },
      sound(v) { $('sound').setAttribute('aria-pressed', v); },
      distance: showDistance,
      marks(list, total, label) {
        $('score-label').textContent = label;
        $('marks').innerHTML = Array.from({ length: total }, (_, i) => { const m = list[i]; return `<li class="${m === undefined ? (i === list.length ? 'now' : '') : m ? 'good' : 'bad'}">${m === undefined ? '' : m ? TICK : CROSS}</li>`; }).join('');
      },
      tip(text, hand) { tip.hidden = !text; if (text) { tip.querySelector('p').textContent = text; $('hand').setAttribute('class', hand || ''); $('hand').style.display = hand === 'none' ? 'none' : ''; } },
      note(text, seconds) { clearTimeout(noteTimer); if (!text) { note.classList.remove('show'); return; } note.textContent = text; note.classList.add('show'); noteTimer = setTimeout(() => note.classList.remove('show'), (seconds || 2.4) * 1000); },
      speed(kmh) { $('speed').hidden = !kmh; if (kmh) $('speed').innerHTML = `<b>${Math.round(kmh)}</b>km/h`; },
      result(r) { result.hidden = !r; if (!r) return; hud.hidden = true; $('result-count').textContent = r.count; $('result-title').textContent = r.title; $('result-best').textContent = r.best; $('again').focus({ preventScroll: true }); },
      // Share of the screen the open panel covers, so the camera can look past it.
      cover() {
        const p = [menu, sheet, result].find(e => !e.hidden); if (!p) return { x: 0, y: 0 };
        const r = p.getBoundingClientRect(), w = innerWidth, h = innerHeight;
        return r.width < w * 0.62 && p === menu ? { x: (r.right / w) / 2, y: 0 } : { x: 0, y: -((h - r.top) / h) / 2 };
      }
    };
    return U;
  }

  PS.ui = { init };
})(window);
