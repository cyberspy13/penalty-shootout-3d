// Runs the game: settings, five shots a round, the cameras, and the loop that draws every frame.
(function (root) {
  const PS = root.PS, T = root.THREE, R = PS.BALL.r, GOAL = PS.GOAL, SHOTS = PS.SHOTS_PER_ROUND;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0), between = (a, b) => a + (b - a) * Math.random();
  const LIME = '#d4f01e', LIME_SIDE = '#6d8600', RED = '#e8274b', RED_SIDE = '#8a0f2a';

  // ---- Settings, remembered on this device ----
  const KEY = 'penalty-shootout-3d';
  const settings = { role: 'keeper', controls: 'swipe', level: 'medium', distance: PS.DISTANCE.start, sound: true, best: {}, learned: {}, mode: 'penalties', club: 'city', position: 'ST', record: { won: 0, drawn: 0, lost: 0 } };
  function recall() {
    let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private browsing */ }
    if (!s || typeof s !== 'object') return;
    const D = PS.DISTANCE;
    if (s.role === 'keeper' || s.role === 'taker') settings.role = s.role;
    if (s.controls === 'swipe' || s.controls === 'tap') settings.controls = s.controls;
    if (Object.keys(PS.LEVELS).includes(s.level)) settings.level = s.level;
    if (s.distance >= D.min && s.distance <= D.max) settings.distance = Math.round(s.distance / D.step) * D.step;
    if (typeof s.sound === 'boolean') settings.sound = s.sound;
    if (s.mode === 'penalties' || s.mode === 'match') settings.mode = s.mode;
    if (Object.keys(PS.CLUBS).includes(s.club)) settings.club = s.club;
    if (PS.FORMATION.some(f => f.id === s.position)) settings.position = s.position;
    for (const n of ['best', 'learned', 'record']) if (s[n] && typeof s[n] === 'object') for (const k of Object.keys(s[n])) if (Number.isFinite(s[n][k])) settings[n][k] = s[n][k];
  }
  function remember() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* private browsing */ } }

  function problem(text) {
    document.getElementById('loading').hidden = true;
    const p = document.createElement('p'); p.className = 'problem'; p.setAttribute('role', 'alert'); p.textContent = text; document.body.append(p);
  }

  async function start() {
    recall();
    const canvas = document.getElementById('pitch');
    // The boards and shirts are painted with this font, so wait for it (but not for ever).
    try { await Promise.race([Promise.all(['italic 800', '600'].map(w => document.fonts.load(w + ' 80px "Barlow Condensed"'))), new Promise(ok => setTimeout(ok, 2500))]); } catch (e) { /* the fallback font will do */ }
    let world;
    try { world = PS.world.create(canvas); } catch (e) { console.error(e); problem('This device could not start the 3D view. Try another browser, or update this one.'); return; }
    await run(canvas, world);
  }

  async function run(canvas, world) {
    const { keeper, taker, keeperBody, takerBody, ball, goal, stadium, banner, title, confetti, target, camera } = world;
    const A = PS.audio, duel = new PS.duel.Duel(keeper);
    const touch = matchMedia('(pointer: coarse)').matches;

    // menu, distance (choosing it), ready, run (the run-up), flight, after, result; or match and over (its result)
    let state = 'menu', clock = 0, rate = 1, marks = [], sides = [], round = null, wish = '';
    let plan = null, kick = null, early = 0, seen = null, cutAt = 0, endAt = 0, cutDone = false, camSpeed = 3;
    const level = () => PS.LEVELS[round ? round.level : settings.level], matching = () => settings.mode === 'match', keeping = () => matching() ? settings.position === 'GK' : settings.role === 'keeper';
    const size = () => Math.min(innerWidth, innerHeight), playing = () => ['ready', 'run', 'flight', 'after'].includes(state);

    // ---------------------------------------------------------------- Cameras
    // The best view for the part of the screen that is not under a menu.
    const free = { w: 1, h: 1 };
    function clearRoom(now) { const c = U.cover(); free.w = 1 - 2 * c.x; free.h = 1 - 2 * Math.abs(c.y); world.offset(c.x, c.y, now); }
    function fit(make) {
      const aspect = innerWidth * free.w / (innerHeight * free.h), v = make(aspect);
      v.fov = Math.atan(Math.tan(v.fov * Math.PI / 360) / free.h) * 360 / Math.PI; return v;
    }
    const home = () => matching() ? poster() : fit(a => (keeping() ? PS.world.keeperView : PS.world.takerView)(settings.distance, a));
    const where = V(), ahead = V(), quat = new T.Quaternion();
    // In front of a player, moving along with them.
    function portrait(p, body, back, side, up, fov) {
      body.mesh.updateWorldMatrix(true, false); where.copy(p.rig.at.hips); body.mesh.localToWorld(where); body.mesh.getWorldQuaternion(quat); ahead.set(0, 0, 1).applyQuaternion(quat);
      const high = Math.max(0.45, where.y);
      return fit(a => ({ at: V(where.x + ahead.x * back - ahead.z * side, up, where.z + ahead.z * back + ahead.x * side), look: V(where.x, lerp(high, 1.15, 0.35), where.z), fov: a < 1 ? fov * 1.45 : fov }));
    }
    // Follows a shot over the taker's head, keeping the whole goal in the picture.
    function chase() {
      const b = duel.at, z = Math.min(14.2, settings.distance + 3.6);
      return fit(a => ({ at: V(b.x * 0.12 + 0.9, 3.1, z), look: V(b.x * 0.2, 1.15, 0), fov: clamp(2 * Math.atan(5.4 / z / a) * 180 / Math.PI, 20, 72) }));
    }
    let shot = null;                                       // the moving camera in use, if any
    // Behind the match menu: you in the shirt you picked.
    const poster = () => keeping() ? portrait(keeper, keeperBody, 3.4, -0.75, 1.42, 33) : portrait(taker, takerBody, 3.1, -0.7, 1.45, 33);

    // ---------------------------------------------------------------- Putting everyone in place
    function dress() {
      const me = keeping(); keeperBody.group.visible = !matching() || me; takerBody.group.visible = !matching() || !me;
      if (matching()) {
        const c = PS.CLUBS[settings.club], other = PS.CLUBS[settings.club === 'city' ? 'united' : 'city'], f = PS.FORMATION.find(p => p.id === settings.position), who = Object.assign({}, PS.YOU_SHOOTER, { number: f.number, boots: LIME });
        (me ? keeperBody : takerBody).dress(me ? c.keeper : c.kit, who); title.set([c.name.toUpperCase(), c.colour, c.deep], ['V ' + other.name.toUpperCase(), '#f7faf2', '#6d7f75'], true); day.decor(c, other); return;
      }
      title.set(['PENALTY', LIME, '#5f7400'], ['SHOOT-OUT 3D', '#f7faf2', '#6d7f75']); day.decor();
      keeperBody.dress(me ? PS.KITS.you : PS.KITS.ai, me ? PS.YOU_KEEPER : PS.AI_KEEPER);
      takerBody.dress(me ? PS.KITS.ai : PS.KITS.you, me ? PS.AI_TEAM[marks.length % PS.AI_TEAM.length] : PS.YOU_SHOOTER);
    }
    function place() {
      const d = matching() ? PS.DISTANCE.start : settings.distance; world.setDistance(d); duel.place(d); keeper.reset(); taker.reset(keeping()); taker.eager = false; keeper.goBig = false; keeper.clap = 0;
      ball.trail.clear(); target.hide(); banner.hide(); confetti.clear(); plan = kick = null; early = 0; rate = 1; shot = null; seen = null; wait();
    }
    const wait = () => { aiming = null; origin = null; };
    function scoreboard() {
      const good = marks.filter(Boolean).length, bad = marks.length - good;
      U.marks(marks, SHOTS, marks.length ? `${keeping() ? 'Saved' : 'Scored'} ${good} of ${marks.length}` : '');
      stadium.screens.draw({ left: 'YOU', right: 'AI', a: good, b: bad, foot: `SHOT ${Math.min(SHOTS, marks.length + 1)} OF ${SHOTS}` });
    }

    // ---------------------------------------------------------------- Menus
    function showMenu() {
      if (state === 'match' || state === 'over') { day.pause(true); day.show(false); shot = shot || home; }
      if (state === 'flight') { wish = 'menu'; return; }
      if (state === 'after' && marks.length >= SHOTS) { finish(); return; }
      const glide = !shot;
      wish = ''; state = 'menu'; clock = 0; A.tension(0); U.speed(0); U.tip(''); U.note('');
      U.menu(true, canCarryOn()); title.holder.visible = true; dress(); place(); clearRoom(!glide); if (glide) world.go(home(), 4); else world.cut(home());
    }
    const canCarryOn = () => matching() ? day.canCarryOn() : !!round && marks.length < SHOTS && round.role === settings.role && round.level === settings.level;
    function play() {
      if (matching()) { kickOff(); return; }
      const glide = state === 'menu' ? 4 : 0;
      round = { role: settings.role, level: settings.level }; marks = []; sides = [];
      U.result(null); U.menu(false); U.hud(true, round.role); title.holder.visible = false; next(glide);
    }
    // A new match. The first time it takes a moment to make both teams.
    function kickOff() {
      const cover = document.getElementById('loading'); cover.firstElementChild.textContent = 'The teams are coming out'; cover.hidden = false; cover.classList.remove('gone'); state = 'wait';
      requestAnimationFrame(() => setTimeout(() => {
        U.result(null); U.menu(false); U.hud(true, 'match'); U.tip(''); title.holder.visible = false; shot = null; free.w = free.h = 1; world.offset(0, 0, true); state = 'match'; day.start(); quiet = performance.now() + 1500; cover.classList.add('gone'); setTimeout(() => { if (cover.classList.contains('gone')) cover.hidden = true; }, 600);
      }, 30));
    }
    function matchOver(r) { state = 'over'; remember(); U.tip(''); U.note(''); U.fullTime(r); clearRoom(); }
    function carryOn() { if (!canCarryOn()) return; if (matching()) { U.menu(false); U.hud(true, 'match'); title.holder.visible = false; shot = null; free.w = free.h = 1; world.offset(0, 0, true); state = 'match'; day.resume(); return; } U.menu(false); U.hud(true, round.role); title.holder.visible = false; next(4); }
    function openDistance() {
      if (state === 'flight') { wish = 'distance'; return; }
      if (state === 'after' && marks.length >= SHOTS) return;
      const glide = !shot;
      wish = ''; state = 'distance'; A.tension(0); U.speed(0); U.tip(''); U.note(''); U.sheet(true); dress(); place(); clearRoom(!glide); if (glide) world.go(home(), 5); else world.cut(home()); scoreboard();
    }
    function change(name, value) {
      settings[name] = value; remember();
      if (name === 'sound') { A.start(); A.set(value); U.sound(value); }
      if (name === 'distance') { if (state === 'menu' || state === 'distance') { place(); world.go(home(), 6); } A.tick(); }
      if (name === 'role' || name === 'mode' || name === 'club' || name === 'position') { dress(); place(); clearRoom(); shot = matching() ? home : null; world.cut(home()); }
      if (['role', 'level', 'mode', 'club', 'position'].includes(name)) { U.menu(true, canCarryOn()); if (name === 'mode') { clearRoom(true); world.cut(home()); } }
      if (name !== 'distance') A.click();
    }
    const U = PS.ui.init(settings, { change, play, carryOn, menu: showMenu, openDistance, closeDistance() { U.sheet(false); next(5); } });
    const day = PS.matchday.create(world, U, settings, { menu: showMenu, over: matchOver, fit });

    // ---------------------------------------------------------------- One shot
    // glide: camera speed to move over there; without it the picture cuts straight to the next shot.
    function next(glide) {
      if (marks.length >= SHOTS) { finish(); return; }
      state = 'ready'; clock = 0; wish = ''; dress(); place(); clearRoom(!glide);
      if (glide) world.go(home(), glide); else world.cut(home());
      U.speed(0); U.note(''); scoreboard(); tip(); stadium.boards();
      if (marks.length === 2) stadium.wave();
      if (marks.length === 1 && touch && innerHeight > innerWidth && !settings.learned.turn) { settings.learned.turn = 1; remember(); U.note('Turn your phone sideways for a bigger goal', 3); }
    }
    const lesson = () => settings.role + '-' + settings.controls;
    function tip() {
      if ((settings.learned[lesson()] || 0) >= 2) { U.tip(''); return; }
      const swipe = settings.controls === 'swipe';
      if (keeping()) U.tip(swipe ? touch ? 'Swipe where you want to dive when the ball is kicked' : 'Drag where you want to dive when the ball is kicked' : 'Tap where you want to dive when the ball is kicked', swipe ? 'side' : 'tap');
      else U.tip(swipe ? touch ? 'Swipe from the ball to the goal' : 'Drag from the ball to the goal, then let go' : 'Press on the goal, hold for power, let go to shoot', swipe ? 'up' : 'tap');
    }
    function learn() { const n = lesson(); if ((settings.learned[n] || 0) < 2) { settings.learned[n] = (settings.learned[n] || 0) + 1; remember(); } U.tip(''); }

    function readyKick() {
      kick = duel.kick(plan.x, plan.y, plan.speed, plan.spin) || duel.kick(plan.x, 1, 30, { x: 0, y: 0, z: 0 });
      rate = PS.duel.clockRate(round.level, settings.distance, kick.v.time);
    }
    // The AI makes up its mind and starts its run-up.
    function aiRuns() {
      plan = PS.ai.planShot(round.level, settings.distance, Math.random, sides);
      readyKick();
      state = 'run'; clock = 0; origin = null; taker.run(clamp(-plan.x / 3.5, -1, 1)); taker.away = Math.random() < 0.5 ? 0.8 : -0.8; A.tension(0.8);
    }
    // You have chosen your shot: x, y on the goal line, power 0 to 1, bend -1 to 1.
    function shoot(x, y, power, bend) {
      const k = aimed(x, y, power, bend, PS.aim.kickSpread(power, settings.distance));
      if (!k) return;
      kick = k; state = 'run'; clock = 0; learn(); taker.run(clamp(-x / 3.5, -1, 1)); taker.away = x > 0 ? 0.8 : -0.8;
      preview({ x, y, power, bend }); A.tension(0.8);
      duel.guard(round.level, kick, Math.random);
    }
    // Shots aimed just outside the frame are pulled in a little on the easier levels.
    function held(x, y) {
      const w = GOAL.half - R - 0.06, h = GOAL.height - R - 0.06, s = level().steady;
      return { x: Math.abs(x) > w && Math.abs(x) < w + s + 0.12 ? Math.sign(x) * w : clamp(x, -9, 9), y: y > h && y < h + s + 0.12 ? h : clamp(y, R + 0.02, 7) };
    }
    function aimed(x, y, power, bend, spread) {
      const p = held(x, y), to = { x: p.x + PS.ai.bell(Math.random, spread), y: Math.max(R + 0.02, p.y + PS.ai.bell(Math.random, spread * 0.7)) };
      const k = duel.kick(to.x, to.y, PS.aim.kickSpeed(power, settings.distance), PS.aim.kickSpin(bend, power)); if (!k) return null;
      // Points along the way, for the dots.
      const b = Object.assign(PS.physics.newBall(0, R, settings.distance), { vx: k.v.vx, vy: k.v.vy, vz: k.v.vz, sx: k.spin.x, sy: k.spin.y, sz: k.spin.z }), path = [[b.x, b.y, b.z]];
      for (let i = 0; i < 900 && b.z > 0; i++) { PS.physics.fly(b, 1 / 240); if (i % 8 === 7) path.push([b.x, Math.max(R, b.y), b.z]); }
      k.path = path.length > 1 ? path : null; return k;
    }

    function strike(late) {
      if (keeping()) {
        // Diving too soon gives the game away.
        if (early > 0.12) { const p = PS.ai.punishEarlyDive(plan, round.level, duel.aim.x, Math.random); if (p !== plan) { plan = p; seen = 'early'; readyKick(); } }
        sides.push(plan.side);
      }
      state = 'flight'; clock = late; duel.strike(kick);
      const kmh = kick.v.speed * 3.6, hard = clamp((kmh - 60) / 60, 0, 1);
      A.kick(hard); A.tension(0.25); U.speed(kmh); trailTint.set(hard > 0.75 ? '#ffd9a0' : '#ffffff');
      if (!keeping()) { shot = chase; camSpeed = 3; target.hide(0.35); }
    }

    // ---------------------------------------------------------------- Diving
    // Seconds until the ball reaches the gloves.
    const left = () => (kick.meeting ? kick.meeting.t - duel.time : 0.5) / rate + (state === 'run' ? -taker.t : 0);
    // x, y in the goal as you see it: right is positive.
    function dive(right, y) {
      if (state === 'run' && taker.t < -0.55) { U.note('Wait for the kick', 1.1); return false; }
      if ((state !== 'run' && state !== 'flight') || duel.result || !duel.send(-right, y, 1, left())) return false;
      early = state === 'run' ? -taker.t : 0; learn(); return true;
    }
    // Standing still still stops a ball that comes straight at you.
    function stand() {
      const m = duel.meeting; if (!m || keeper.state !== 'ready' || duel.result || Math.abs(m.x) > 0.62 || m.y > 2.45) return;
      const t = left(); if (t <= PS.moves.diveTime(Math.abs(m.x), m.y) * 1.05) duel.send(m.x, m.y, 1, t);
    }

    // ---------------------------------------------------------------- Results
    const WORDS = { save: 'SAVED!', catch: 'CAUGHT!', post: 'POST!', bar: 'CROSSBAR!', wide: 'WIDE!', over: 'OVER!', goal: 'GOAL!' };
    function decided(result) {
      const scored = result === 'goal', good = scored !== keeping(), b = duel.ball, stopped = result === 'save' || result === 'catch';
      marks.push(good); state = 'after'; clock = 0; cutDone = false; cutAt = scored || keeping() ? 0.95 : 1.05; endAt = cutAt + 2.0;
      let word = WORDS[result];
      if (scored && duel.frame) word = 'IN OFF THE ' + (duel.frame === 'bar' ? 'BAR!' : 'POST!');
      else if (scored && good && Math.abs(b.x) > 2.7 && b.y > 1.6) word = 'TOP CORNER!';
      else if (stopped && good && Math.abs(b.x) > 2.5) word = 'WHAT A SAVE!';
      banner.show(word, good ? LIME : RED, good ? LIME_SIDE : RED_SIDE, 2.2);
      stadium.screens.draw({ big: WORDS[result], colour: good ? LIME : RED }); stadium.boards(Array(6).fill(WORDS[result]), good ? '#16241c' : '#3a0713', good ? LIME : '#ff2f55');
      target.hide(0.25); A.tension(0); if (keeping()) shot = null;
      if (good) { stadium.cheer('you', 1); A.cheer(1); buzz(scored ? [30, 40, 60] : 45); } else { stadium.cheer('ai', 1); A.groan(0.9); A.cheer(0.3); }
      // Whoever held on to the ball keeps it; everyone else shows how they feel.
      if (result !== 'catch') keeper.react(scored ? 'sad' : 'happy');
      taker.react(scored ? 'happy' : 'sad');
      U.marks(marks, SHOTS, `${keeping() ? 'Saved' : 'Scored'} ${marks.filter(Boolean).length} of ${marks.length}`);
      if (seen === 'early' && scored) U.note('You went early, so they picked the other side', 2.8);
      else if (keeping() && scored && !duel.aim) U.note(settings.controls === 'swipe' ? 'Swipe as soon as the ball is kicked' : 'Tap as soon as the ball is kicked', 2.4);
    }
    const buzz = p => { if (touch && navigator.vibrate) navigator.vibrate(p); };
    // A closer look at whoever has something to celebrate, or not.
    function reaction() {
      const scored = duel.result === 'goal', stopped = duel.result === 'save' || duel.result === 'catch', side = duel.at.x < 0 ? 1 : -1;
      if (scored || (!keeping() && !stopped)) shot = () => portrait(taker, takerBody, scored ? 4.3 : 3.5, 0.9 * side, 1.35, 38);
      else shot = () => portrait(keeper, keeperBody, 4.6, 1.5 * side, 0.95, 38);
      camSpeed = 9; world.cut(shot());
      if (marks[marks.length - 1]) { where.y = 0.1; confetti.burst(where, [LIME, '#ffffff', '#ff5a36', '#2b6bff'], 3.2); }
    }

    const TITLES = {
      keeper: ['The AI won this one', 'One is a start', 'Getting your eye in', 'Safe hands', 'What a goalkeeper!', 'Nothing gets past you!'],
      taker: ['The keeper won this one', 'Off the mark', 'Finding your range', 'Good shooting', 'Deadly from there!', 'Five out of five!']
    };
    function finish() {
      const good = marks.filter(Boolean).length, id = round.role + '-' + round.level, old = settings.best[id];
      if (old === undefined || good > old) { settings.best[id] = good; remember(); }
      state = 'result'; clock = 0; dress(); place(); U.tip(''); U.note(''); U.speed(0);
      const p = keeping() ? keeper : taker, body = keeping() ? keeperBody : takerBody, name = round.level[0].toUpperCase() + round.level.slice(1);
      if (keeping()) keeper.react(good >= 3 ? 'happy' : 'sad');
      U.result({ count: `${keeping() ? 'Saved' : 'Scored'} ${good} of ${SHOTS}`, title: TITLES[round.role][good], best: old === undefined ? `Your first round on ${name}` : good > old ? `A new best on ${name}. It was ${old}.` : `Your best on ${name} is ${settings.best[id]} of ${SHOTS}` });
      stadium.screens.draw({ left: 'YOU', right: 'AI', a: good, b: SHOTS - good, foot: 'FULL TIME' }); stadium.boards();
      clearRoom(true); shot = () => portrait(p, body, 4.4, 0.8, 1.3, 40); world.cut(shot()); camSpeed = 4; round = null;
      A.whistle(true); if (good >= 3) { A.cheer(0.8); stadium.cheer('you', 1); where.y = 0.1; confetti.burst(where, [LIME, '#ffffff', '#ff5a36', '#2b6bff'], 3.2); }
    }

    // ---------------------------------------------------------------- Aiming (when you shoot)
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    // The spot on the goal behind a point on the screen. A point on the grass means a low shot that way.
    function onGoal(px, py) {
      ray.setFromCamera(ndc.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
      const o = ray.ray.origin, d = ray.ray.direction, D = settings.distance;
      if (d.y < 0) {
        const t = (R - o.y) / d.y, z = o.z + d.z * t;
        if (z > 0) { if (z > D - 0.4) return null; return { x: clamp((o.x + d.x * t) * D / (D - z), -9, 9), y: R + 0.06 }; }
      }
      const t = -o.z / d.z; return t > 0 ? { x: o.x + d.x * t, y: o.y + d.y * t } : null;
    }
    const spot = V();
    function fromSwipe(path) {
      const s = PS.aim.readSwipe(path, size()); if (!s || s.share < 0.06 || s.dy > -0.03 * size()) return null;
      spot.set(0, R, settings.distance).project(camera);
      const p = onGoal((spot.x + 1) / 2 * innerWidth + s.dx, (1 - spot.y) / 2 * innerHeight + s.dy);
      return p && { x: p.x, y: p.y, power: s.power, bend: s.bend };
    }
    function preview(a) { const p = held(a.x, a.y); target.at(p.x, p.y, LIME); target.close(-1); target.power(a.power, 0.72); const k = aimed(a.x, a.y, a.power, a.bend || 0, 0); target.path(k && k.path); }
    // Tap and keyboard: power goes up and down for as long as you hold.
    const charge = t => { const k = (t * 0.85 + 0.12) % 2; return k < 1 ? k : 2 - k; };

    let origin = null, aiming = null, keySpot = { x: 0, y: 1.1 }, keyDive = 0;
    const input = PS.input.listen(canvas, {
      down(p) {
        A.start(); if (state === 'match' || state === 'over') return;
        if (state === 'after') { if (clock > 0.7) skip(); return; }
        origin = p;
        if (keeping()) { if (settings.controls === 'tap') { const g = onGoalFromBehind(p.x, p.y); if (g) dive(g.right, g.y); } }
        else if (state === 'ready' && settings.controls === 'tap') aiming = { by: 'finger', t: 0, x: p.x, y: p.y, lift: p.touch ? size() * 0.13 : 0 };
      },
      move(p, path) {
        if (state === 'match' || state === 'over') return;
        if (keeping()) { if (settings.controls === 'swipe') swiped(p); return; }
        if (state !== 'ready') return;
        if (aiming && aiming.by === 'finger') { aiming.x = p.x; aiming.y = p.y; } else if (settings.controls === 'swipe') { const a = fromSwipe(path); if (a) preview(a); else target.hide(0.1); }
      },
      up(p, path) {
        if (state === 'match' || state === 'over') return;
        if (keeping()) { if (settings.controls === 'swipe' && origin) swiped(p, true); origin = null; return; }
        if (state !== 'ready') return;
        if (aiming && aiming.by === 'finger') { const g = onGoal(p.x, p.y - aiming.lift), k = charge(aiming.t); aiming = null; if (g) shoot(g.x, g.y, k, 0); else target.hide(0.1); return; }
        if (settings.controls !== 'swipe') return;
        const a = fromSwipe(path);
        if (a) shoot(a.x, a.y, a.power, a.bend); else { target.hide(0.1); if (path.length > 2) U.note('Swipe up, from the ball to the goal', 1.8); }
      },
      cancel() { origin = null; aiming = null; if (state === 'ready') target.hide(0.1); },
      key(name, pressed, held) {
        if (pressed) A.start(); if (state === 'match' || state === 'over' || state === 'wait') return;
        if (name === 'menu') { if (pressed) { if (playing()) showMenu(); else if (state === 'distance') { U.sheet(false); next(5); } else if (state === 'menu') carryOn(); } return; }
        if (state === 'after') { if (pressed && clock > 0.7) skip(); return; }
        if (keeping()) { if (pressed && name !== 'go' && (state === 'run' || state === 'flight')) { lastHeld = new Set(held); if (keeper.state === 'ready' && !keyDive) keyDive = 0.045; else if (keeper.state === 'dive' && keeper.t < 0.14) steerKeys(held); } return; }
        if (state === 'ready' && name === 'go') { if (pressed) aiming = { by: 'keys', t: 0 }; else if (aiming && aiming.by === 'keys') { const k = charge(aiming.t); aiming = null; shoot(keySpot.x, keySpot.y, k, 0); } }
      }
    });

    // Where the ball is going, once it has been kicked.
    const heading = () => state === 'flight' && duel.meeting ? { right: -duel.meeting.x, y: duel.meeting.y } : null;
    // Goalkeeper: a swipe counts as soon as the finger has clearly moved.
    function swiped(p, last) {
      if (!origin) { origin = p; return; }
      const dx = p.x - origin.x, dy = p.y - origin.y, l = Math.hypot(dx, dy), s = size(), pace = l / s / Math.max(0.02, (p.t - origin.t) / 1000);
      if (keeper.state === 'dive' && origin.used && keeper.t < 0.16) { const d = PS.aim.diveFromSwipe(dx, dy, s, Math.max(pace, origin.used), heading()); if (d) duel.steer(-d.right, d.y, left()); return; }
      if (origin.used) return;
      if (l < s * (last ? 0.035 : 0.09)) { if (p.t - origin.t > 320) origin = p; return; }      // resting or drifting, not a swipe
      const d = PS.aim.diveFromSwipe(dx, dy, s, pace, heading()); if (!d) return;
      if (state === 'run' || state === 'flight') { dive(d.right, d.y); origin.used = pace; }
    }
    // Tap to dive: the tapped point, where the gloves meet the ball.
    function onGoalFromBehind(px, py) {
      ray.setFromCamera(ndc.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
      const o = ray.ray.origin, d = ray.ray.direction, t = (PS.duel.GLOVES - o.z) / d.z; return t > 0 ? PS.aim.diveTo(-(o.x + d.x * t), o.y + d.y * t) : null;
    }
    const D3 = PS.aim.DIVE;
    function keyAim(held) {
      const h = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), v = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      return { right: h * 2.95, y: v > 0 ? (h ? 1.9 : 2.2) : v < 0 ? 0.3 : D3.middle };
    }
    function steerKeys(held) { const a = keyAim(held); duel.steer(-a.right, a.y, left()); }
    // On to the next shot, or to whatever was asked for while the ball was in the air.
    function skip() { const w = wish; wish = ''; if (marks.length >= SHOTS || !w) next(); else if (w === 'menu') showMenu(); else openDistance(); }

    // ---------------------------------------------------------------- Every frame
    const trailTint = new T.Color('#fff'), look = V(), look2 = V();
    function advance(dt) {
      clock += dt;
      if (state === 'ready') {
        const c = clock; keeper.clap = c < 1.0 && marks.length === 0 ? Math.min(1, c * 4, (1.0 - c) * 5) : 0;
        if (c > 0.55 && c - dt <= 0.55) { A.whistle(); taker.eager = true; }
        if (keeping()) { if (c > readyFor) { readyFor = between(1.15, 1.9); aiRuns(); } }
        else {
          keeper.goBig = Math.sin(c * 1.7) > 0.45;
          if (aiming) { aiming.t += dt; const g = aiming.by === 'finger' ? onGoal(aiming.x, aiming.y - aiming.lift) : keySpot; if (g) preview({ x: g.x, y: g.y, power: charge(aiming.t) }); }
          const h = (input.held.has('right') ? 1 : 0) - (input.held.has('left') ? 1 : 0), v = (input.held.has('up') ? 1 : 0) - (input.held.has('down') ? 1 : 0);
          if (h || v) { keySpot.x = clamp(keySpot.x + h * dt * 3.4, -4.2, 4.2); keySpot.y = clamp(keySpot.y + v * dt * 2.2, 0.17, 2.9); if (!aiming) preview({ x: keySpot.x, y: keySpot.y, power: 0.5 }); }
        }
      }
      if (keyDive && (keyDive -= dt) <= 0) { keyDive = 0; const a = keyAim(input.held.size ? input.held : lastHeld); dive(a.right, a.y); }
      if (state === 'flight' && !duel.result) {
        if (keeping()) { stand(); duel.help(level().hands); mark(); } else duel.help(level().aiHands);
      }
      if (state === 'run' && !keeping()) duel.react(taker.t); else if (state === 'flight' && !keeping() && !duel.result) duel.react(clock);
      if (state === 'after') {
        rate = Math.min(1, rate + dt * 2.2);
        if (!cutDone && !wish && clock > cutAt) { cutDone = true; reaction(); }
        if (clock > endAt || (wish && clock > 0.9)) skip();
      }
      if (duel.result && rate < 1 && (duel.result === 'save' || duel.result === 'catch')) rate = 1;
    }
    let readyFor = 1.4, lastHeld = new Set();
    // Shows where the shot is heading, on the levels that help you.
    function mark() {
      const m = duel.meeting, total = duel.meeting && duel.meeting.t, done = duel.time / total;
      if (!m || done < level().marker || done > 1 || level().marker > 1) return;
      target.at(m.x, m.y, '#ffffff'); target.close(1 - done, RED); target.power(-1); target.path(null);
    }

    function hear(events) {
      for (const e of events) {
        if (e.type === 'post' || e.type === 'bar') { A.post(clamp(e.power / 22, 0.2, 1)); world.shake(0.7); }
        else if (e.type === 'net') { A.net(clamp(e.power / 24, 0.1, 1)); world.shake(0.25); }
        else if (e.type === 'glove' || e.type === 'catch') { A.glove(clamp(e.power / 24, 0.2, 1)); world.shake(0.4); }
        else if (e.type === 'body') A.body();
        else if (e.type === 'bounce') { if (e.power > 1) A.bounce(e.power); }
        else if (e.type === 'board') A.thud();
        else if (e.type === 'result' && state === 'flight') decided(e.result);
      }
    }

    // On the match menu you look into the camera.
    const posing = () => matching() && state === 'menu', into = (body, out) => body.group.worldToLocal(out.copy(camera.position));
    function move(dt) {
      const b = duel.at, D = matching() ? PS.DISTANCE.start : settings.distance;
      look2.set(-b.x, b.y, D - b.z); if (posing()) into(takerBody, look2); taker.update(dt, look2);
      const late = state === 'run' && taker.t >= 0 ? taker.t : -1; if (late >= 0) strike(late);
      look.set(b.x, b.y, b.z - PS.duel.STAND); if (posing()) into(keeperBody, look); keeper.update(dt, look);
      if (keeper.thud) { keeper.thud = false; A.thud(); world.shake(0.2); }
      hear(duel.update(late >= 0 ? late : dt, rate, keeping() ? level().reach : level().aiReach));
      goal.net.update(dt * rate, duel.ball);
      const s = duel.ball, air = !s.asleep && s.sx === 0 && s.y > R + 0.02;
      ball.place(duel.at); if (!s.asleep) ball.roll(air ? -13 : s.sx, s.sy, s.sz, dt * rate);
    }

    // When a device cannot keep up, draw a little less at a time, for as long as that helps.
    let last = 0, before = 0, quiet = 0, step = 0, useless = 0, undo = null; const times = [];
    const blur = () => { const r = world.size.ratio; world.setRatio(r * 0.82); undo = () => world.setRatio(r); return world.size.ratio < r; };
    const EASIER = [() => world.simplify(1), blur, () => world.simplify(2), blur, blur, blur];
    function tune(real) {
      if (step >= EASIER.length || useless > 1 || real > 0.2 || last < quiet) return;
      times.push(real); if (times.length < 45) return;
      // A hiccup now and then does not make a device slow, so the four longest do not count.
      const mean = times.sort((a, b) => a - b).slice(0, -4).reduce((a, b) => a + b) / (times.length - 4); times.length = 0;
      // No faster than before: some phones never go above 30 pictures a second, so give the sharpness back.
      if (before && mean > before * 0.95) { useless++; if (undo) undo(); } else if (before) useless = 0;
      before = 0; undo = null; if (mean < 0.0225 || useless > 1) return;
      while (step < EASIER.length && !EASIER[step++]()) { /* nothing to gain here, try the next one */ }
      before = mean;
    }

    function draw(dt) {
      if (shot) world.go(shot(), camSpeed);
      title.update(dt, camera, free); world.update(dt);
      ball.trail.update(ball.mesh.position, state === 'flight' && PS.physics.speedOf(duel.ball) > 7, camera, trailTint);
      world.render();
    }
    function frame(now) {
      requestAnimationFrame(frame);
      const real = (now - last) / 1000; last = now; if (document.hidden || real <= 0) return;
      const dt = Math.min(real, 0.05); tune(real); if (state === 'match' || state === 'over') { day.frame(dt); world.render(); return; }
      if (state === 'menu' && matching() && ++idle % 6 === 0) day.build();
      if (state !== 'menu' && state !== 'distance' && state !== 'result') advance(dt); else clock += dt;
      move(dt); draw(dt);
    }

    let idle = 0;
    function resize() { world.resize(innerWidth, innerHeight); if (state === 'match' || state === 'over') { clearRoom(true); day.resize(); return; } clearRoom(true); world.cut(shot ? shot() : home()); }
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { A.sleep(document.hidden); if (document.hidden && state === 'run') next(); if (document.hidden && state === 'match') showMenu(); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); problem('The picture was lost. Reload the page to carry on.'); });
    // Browsers only allow sound after a tap or a key; which event counts differs from one to the next.
    for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => A.start(), { passive: true, capture: true });

    // Draw everything once behind the loading screen, so nothing stutters when it is first needed.
    A.set(settings.sound); U.sound(settings.sound); world.resize(innerWidth, innerHeight);
    U.menu(true, false); title.holder.visible = true; dress(); place(); scoreboard(); clearRoom(true); if (matching()) shot = home; world.cut(home());
    for (const c of new Set(Object.values(WORDS).join('') + 'TOPCORNERWHATASVEINFFBU')) if (PS.LETTERS[c]) PS.words.word(c, null, null);
    banner.show('GOAL!', LIME, LIME_SIDE, 9); confetti.burst(V(0, 1, 0), ['#fff'], 1); target.at(0, 1, '#fff'); target.close(0.5, RED); target.power(0.5, 0.7); target.path([[0, 1, 5], [0, 1, 0]]);
    await Promise.race([world.prepare(), new Promise(ok => setTimeout(ok, 8000))]);
    move(1 / 60); draw(1 / 60); banner.clear(); confetti.mesh.visible = false; target.group.visible = false;
    const cover = document.getElementById('loading'); cover.classList.add('gone'); setTimeout(() => { cover.hidden = true; }, 600);
    last = performance.now(); quiet = last + 1500; requestAnimationFrame(frame);

    // A look inside, for trying things out in the browser's console.
    PS.game = { settings, world, duel, shoot, dive, day, look: () => ({ state, clock, marks: marks.slice(), rate, result: duel.result, plan, kick, runTime: taker.t, keeper: keeper.state, ratio: world.size.ratio }) };
  }

  start();
})(window);
