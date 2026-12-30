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

  const PLAY = {
    outfield: ['Slide your left thumb to run, further out to sprint. The buttons pass, shoot and tackle. Everyone else is AI.', 'Arrow keys or WASD run, Shift sprints, X passes, hold space to shoot. Space also tackles. Everyone else is AI.'],
    keeper: ['Swipe on the right to dive, and move with your left thumb. Everyone else is AI.', 'Drag to dive, or press space with an arrow key. The arrows also move you. Everyone else is AI.']
  };

  // Your place in the team: a pitch seen from the side, your own goal on the left.
  function placePicker(box, choose) {
    const at = f => [f.id === 'GK' ? 6.5 : 25 + (f.line + 0.72) / 1.52 * 63, 50 + f.wide / 0.78 * 38];
    box.innerHTML = `<svg viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#f2f6ec" stroke-width="2"><path vector-effect="non-scaling-stroke" d="M2 2H103V66H2ZM52.500 2V66M2 15H17V53H2M103 15H88V53H103M2 25H7.500V43H2M103 25H97.500V43H103"/><ellipse vector-effect="non-scaling-stroke" cx="52.500" cy="34" rx="9" ry="9"/></g></svg>` +
      PS.FORMATION.map(f => { const [x, y] = at(f); return `<label style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%" title="${f.name}"><input type="radio" name="position" value="${f.id}" aria-label="${f.name}${/^[LR]C/.test(f.id) ? (f.id[0] === 'L' ? ', left' : ', right') : ''}"><span>${f.tag}</span></label>`; }).join('');
    for (const r of box.querySelectorAll('input')) r.addEventListener('change', () => { if (r.checked) choose(r.value); });
    return id => { for (const r of box.querySelectorAll('input')) r.checked = r.value === id; const f = PS.FORMATION.find(p => p.id === id); $('place-name').textContent = f.name + (/^[LR]C/.test(id) ? id[0] === 'L' ? ' on the left' : ' on the right' : ''); };
  }

  function init(settings, on) {
    document.documentElement.style.setProperty('--football', footballImage());
    const menu = $('menu'), hud = $('hud'), sheet = $('sheet'), result = $('result'), note = $('note'), tip = $('tip');
    const keys = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
    const pickers = [...document.querySelectorAll('[data-distance]')].map((b, i) => distancePicker(b, i, v => { on.change('distance', v); showDistance(v); }));
    function showDistance(v) { for (const p of pickers) p(v); $('distance-now').textContent = PS.distanceText(v); }
    const radios = ['mode', 'role', 'controls', 'level', 'club'], badges = {}, badge = club => badges[club] || (badges[club] = PS.badges.picture(club, 128));
    const clubId = c => Object.keys(PS.CLUBS).find(k => PS.CLUBS[k] === c), showPlace = placePicker($('place-map'), id => { on.change('position', id); showPlace(id); showHow(); });
    document.querySelectorAll('.clubs img').forEach((img, i) => { img.src = badge(['city', 'united'][i]); });
    function showMode() { const match = settings.mode === 'match'; for (const e of menu.querySelectorAll('[data-mode]')) e.hidden = e.dataset.mode !== settings.mode; menu.classList.toggle('match', match); const c = PS.CLUBS[settings.club]; $('place-map').style.setProperty('--club', c.colour); $('place-map').style.setProperty('--club-ink', c.ink); showPlace(settings.position); showHow(); }
    function showHow() { if (settings.mode === 'match') { $('how').textContent = PLAY[settings.position === 'GK' ? 'keeper' : 'outfield'][keys ? 1 : 0]; return; } $('how').textContent = HOW[settings.role][settings.controls] + (keys ? settings.role === 'keeper' ? ' The arrow keys work too.' : ' Or aim with the arrow keys and hold space.' : ''); }

    for (const name of radios) for (const r of menu.elements[name]) {
      r.checked = r.value === settings[name];
      r.addEventListener('change', () => { if (r.checked) { on.change(name, r.value); showMode(); } });
    }
    menu.addEventListener('submit', e => { e.preventDefault(); on.play(); });
    $('carry-on').addEventListener('click', on.carryOn);
    $('to-menu').addEventListener('click', on.menu);
    $('to-distance').addEventListener('click', on.openDistance);
    $('sheet-done').addEventListener('click', on.closeDistance);
    $('again').addEventListener('click', on.play);
    $('change').addEventListener('click', on.menu);
    $('sound').addEventListener('click', () => on.change('sound', !settings.sound));
    showDistance(settings.distance); showMode();

    let noteTimer = 0;
    // Buttons must not keep the focus, or the arrow keys would stop working for play.
    const letGo = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); };
    const U = {
      menu(show, canCarryOn) { menu.hidden = !show; $('carry-on').hidden = !canCarryOn; $('play').textContent = canCarryOn ? settings.mode === 'match' ? 'New match' : 'New round' : 'Play'; $('play').classList.toggle('main', !canCarryOn); if (show) { hud.hidden = sheet.hidden = result.hidden = true; for (const n of radios) for (const r of menu.elements[n]) r.checked = r.value === settings[n]; showDistance(settings.distance); showMode(); } else letGo(); },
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
      result(r) { result.hidden = !r; $('result-table').hidden = true; if (!r) return; hud.hidden = true; $('result-count').textContent = r.count; $('result-title').textContent = r.title; $('result-best').textContent = r.best; $('again').focus({ preventScroll: true }); },
      // ---- During a match ----
      radar: $('radar'), pad: { stick: $('stick'), pass: $('pad-pass'), shoot: $('pad-shoot') },
      match(yes) { $('match-pad').hidden = !yes; $('versus').parentElement.hidden = !yes; $('round-score').hidden = $('to-distance').hidden = yes; $('pads').classList.toggle('keys', keys); if (yes) $('say').className = 'match'; },
      versus(clubs, a, b, minute) {
        const v = $('versus'), [i1, i2] = v.querySelectorAll('img'), [n1, n2] = v.querySelectorAll('.name'), [s1, s2] = v.querySelectorAll('b'); if (v.club !== clubs[0]) { v.club = clubs[0]; i1.src = badge(clubId(clubs[0])); i2.src = badge(clubId(clubs[1])); } n1.textContent = clubs[0].short; n2.textContent = clubs[1].short; s1.textContent = a; s2.textContent = b; v.querySelector('time').textContent = minute + "'";
        v.setAttribute('aria-label', `${clubs[0].name} ${a}, ${clubs[1].name} ${b}`);
      },
      actions(pass, shoot) { for (const [id, text] of [['pad-pass', pass], ['pad-shoot', shoot]]) { const b = $(id); b.classList.toggle('off', !text); if (text) b.querySelector('span').textContent = text; } },
      power(k) { $('pad-shoot').firstElementChild.style.transform = `scaleY(${k.toFixed(3)})`; },
      // While the camera shows somebody close by, only the score stays.
      closeUp(yes) { $('match-pad').classList.toggle('quiet', yes); },
      ballWay(p) { const e = $('ball-way'); e.toggleAttribute('hidden', !p); if (p) e.style.transform = `translate(${p.x - 20}px, ${p.y - 20}px) rotate(${p.turn}rad)`; },
      wipe(club) { const w = $('wipe'); w.style.setProperty('--club', club.colour); w.style.setProperty('--club-deep', club.deep); w.firstElementChild.src = badge(clubId(club)); w.hidden = false; w.style.animation = 'none'; void w.offsetWidth; w.style.animation = ''; clearTimeout(w.timer); w.timer = setTimeout(() => { w.hidden = true; }, 760); },
      fullTime(r) {
        U.result({ count: 'Full time', title: r.title, best: r.you }); const t = $('result-table'), n = r.record; t.hidden = false;
        t.innerHTML = `<thead><tr><th scope="col"><img alt="${r.clubs[0].name}" src="${badge(clubId(r.clubs[0]))}" width="40" height="40"><b>${r.score[0]}</b></th><td></td><th scope="col"><b>${r.score[1]}</b><img alt="${r.clubs[1].name}" src="${badge(clubId(r.clubs[1]))}" width="40" height="40"></th></tr></thead><tbody>` + r.rows.map(([name, a, b]) => `<tr><td>${a}</td><th scope="row">${name}</th><td>${b}</td></tr>`).join('') + `</tbody><caption>Your matches: ${n.won} won, ${n.drawn} drawn, ${n.lost} lost</caption>`;
      },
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
