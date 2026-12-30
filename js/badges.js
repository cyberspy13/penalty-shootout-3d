// Club badges, shirt sponsors and everything printed on the shirts. All of it is drawn here, there are no pictures.
(function (root) {
  const PS = root.PS = root.PS || {};
  const FACE = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif', PLAIN = 'Arial, Helvetica, Roboto, sans-serif';
  const TAU = Math.PI * 2;

  // ---- Small helpers. Shapes are written the way SVG writes them. ----
  function shape(g, d, fill, stroke, width) {
    const p = new Path2D(d);
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.stroke(p); }
    if (fill) { g.fillStyle = fill; g.fill(p); }
  }
  function disc(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }

  // Letters along a circle. up: they stand on the outside of the circle, otherwise they hang inside it. stretch: wider letters.
  function ringText(g, text, cx, cy, r, up, size, stretch, gap, colour) {
    g.save(); g.font = `600 ${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = g.strokeStyle = colour; g.lineWidth = size * 0.045; g.lineJoin = 'round';
    const wide = [...text].map(c => g.measureText(c).width * stretch + gap), total = wide.reduce((a, b) => a + b, 0) - gap, s = up ? 1 : -1;
    let at = -total / 2;
    [...text].forEach((c, i) => {
      const a = (at + (wide[i] - gap) / 2) / r; at += wide[i];
      g.save(); g.translate(cx + Math.sin(a) * r, cy - s * Math.cos(a) * r); g.rotate(s * a); g.scale(stretch, 1);
      g.fillText(c, 0, 0); g.strokeText(c, 0, 0); g.restore();
    });
    g.restore();
  }

  // ---------------------------------------------------------------- Badges, drawn on a square of 100 by 100
  const NAVY = '#0b2347', SKY = '#6cabdd', GOLD = '#f2b84b', GOLD2 = '#c98f2a';

  // Manchester City: a ship and a red rose on a shield, in a ring with the name.
  function city(g) {
    disc(g, 50, 50, 50, NAVY); disc(g, 50, 50, 48, SKY); disc(g, 50, 50, 46.8, NAVY); disc(g, 50, 50, 44.6, '#ffffff');
    disc(g, 50, 50, 30.8, NAVY); disc(g, 50, 50, 29.1, '#ffffff'); disc(g, 50, 50, 27.8, SKY);
    ringText(g, 'MANCHESTER', 50, 50, 33.9, true, 11.6, 1.32, 1.15, NAVY);
    ringText(g, 'CITY', 50, 50, 41.8, false, 11.6, 1.32, 1.15, NAVY);
    g.fillStyle = SKY; g.font = `600 8.200px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [t, x] of [['18', 12.6], ['94', 87.4]]) { g.save(); g.translate(x, 50.4); g.scale(1.25, 1); g.fillText(t, 0, 0); g.restore(); }
    const shield = 'M27 27.400Q50 22.400 73 27.400Q76 52 71 62Q64.500 75 50 81.500Q35.500 75 29 62Q24 52 27 27.400Z';
    shape(g, shield, NAVY);
    g.save(); g.translate(50, 52); g.scale(0.915, 0.925); g.translate(-50, -52); shape(g, shield, GOLD); g.restore();
    g.save(); g.translate(50, 52); g.scale(0.85, 0.87); g.translate(-50, -52); g.clip(new Path2D(shield));
    g.fillStyle = '#ffffff'; g.fillRect(20, 20, 60, 33); g.fillStyle = SKY; g.fillRect(20, 52, 60, 34);
    shape(g, 'M24 52L34 52L60 84L50 84ZM41 52L51 52L77 84L67 84ZM58 52L68 52L94 84L84 84Z', '#a3cbee');
    g.fillStyle = GOLD; g.fillRect(20, 51, 60, 1.9); g.restore();
    // The ship: hull, three masts, sails full of wind.
    g.save(); g.translate(0, -0.6);
    shape(g, 'M33.500 46C36.500 47.400 40 48.200 45 48.500C52 48.900 58 47.600 65.500 46.600C63.600 48.300 62.800 49.600 62.500 51.200L38.600 51.200C37.600 48.900 35.800 47.200 33.500 46Z', GOLD2);
    shape(g, 'M41.800 36L41.800 48M50 30.500L50 48M57.800 34.500L57.800 47.500', null, GOLD2, 0.7);
    shape(g, 'M38.400 42C40.800 43 43.600 42.900 45.600 42C47 44 46.800 46 46 47.200C43.400 46.300 40.600 46.600 38.200 47.300C39.200 45.600 39.300 43.600 38.400 42ZM39.400 37.600C41 38.400 43 38.400 44.600 37.700C45.600 39 45.700 40.400 45.300 41.400C43.200 42.200 41 42.200 39 41.300C39.800 40.200 39.900 38.800 39.400 37.600Z', GOLD);
    shape(g, 'M46.900 39.500C49.600 40.700 53 40.600 55.200 39.500C56.900 42 56.700 45 55.700 47C52.600 45.700 49.200 46 46.600 47C47.900 44.600 47.900 41.700 46.900 39.500ZM47.700 34.600C49.800 35.600 52.200 35.500 54 34.700C55.300 36.400 55.300 38 54.800 39C52.300 40 49.500 39.900 47.200 38.800C48.100 37.500 48.200 36 47.700 34.600ZM48.500 31.300C49.800 31.900 51.400 31.900 52.600 31.300C53.400 32.400 53.500 33.400 53.200 34.200C51.500 34.800 49.700 34.700 48.100 34C48.700 33.200 48.800 32.200 48.500 31.300Z', GOLD);
    shape(g, 'M58.400 36.500C59.700 40 61.300 43.500 64.300 45.900C62.200 46 60 46.500 58.400 47Z', GOLD);
    g.restore();
    // The red rose of Lancashire.
    const petal = (r, w, colour) => { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; disc(g, 50 + Math.cos(a) * r, 65.500 + Math.sin(a) * r, w, colour); } };
    petal(4.9, 4.1, NAVY); petal(4.9, 3.4, '#e2262b'); petal(2.3, 2.5, NAVY); petal(2.3, 2, '#e2262b'); disc(g, 50, 65.5, 1.5, GOLD);
  }

  // Manchester United: a ship and a red devil with a trident on a shield, between two ribbons with the name.
  function united(g) {
    const RED = '#da1020', YELLOW = '#ffe100', INK = '#160405';
    g.translate(50, 50); g.scale(0.955, 0.955); g.translate(-50, -50.4);
    // Curls behind the ribbons.
    for (const [x, y] of [[36, 5.4], [50, 3.6], [64, 5.4], [36, 96], [50, 97.4], [64, 96]]) { disc(g, x, y, 4.3, INK); disc(g, x, y, 3.4, '#f0a51d'); }
    for (const s of [-1, 1]) { g.save(); g.translate(50 + s * 41.6, 25); g.rotate(-s * 0.72); shape(g, 'M-4 0L4 0', null, INK, 6.4); shape(g, 'M-4 0L4 0', null, '#f6b92a', 4.4); g.restore(); }
    const shield = 'M30.500 27L69.500 27L69.500 69L50 81.500L30.500 69Z';
    shape(g, shield, YELLOW, INK, 2);
    g.fillStyle = RED; g.fillRect(32.2, 28.8, 35.6, 10.4); g.fillRect(32.2, 40.6, 35.6, 1.7);
    // The ship.
    shape(g, 'M38 35.300L62 35.300L60.800 37.600L39.600 37.600ZM43.600 30.200L48 30.200L48 34.600L43.200 34.600ZM49.200 30.200L53.800 30.200L53.800 34.600L49.200 34.600ZM55 30.200L59.600 30.200L59.600 34.600L55 34.600ZM42 30.600L42 34.600L38.600 34.600Z', YELLOW);
    // The devil: horns, body, raised arm, tail and trident.
    shape(g, 'M46.600 48.800L45.600 43.400L48.200 45.700L50 42.800L51.800 45.700L54.400 43.400L53.400 48.800C53 51 51.700 52.600 50 52.900C48.300 52.600 47 51 46.600 48.800Z', RED);
    shape(g, 'M45 52.600C48 51.800 53.400 52 57.200 53.400C60.400 54.600 60.800 57.600 59 60L56.600 58.600C56.900 57.600 56.600 57 55.600 56.900C55.400 59.200 55 61.400 54.200 63.200C56.200 65 56 68 53.600 70.200L52.200 74.800C52.300 76.800 50.400 78.400 47.200 78.200C47.300 76.600 47.600 75.600 48.200 74.600L48.400 68.600L46 66.600L43.200 70C42.800 71.600 41.300 72.400 40 72.100C40.200 70.300 40.700 69 41.600 68.200L44.200 62.600C43.800 60.800 43.600 59 43.700 57.400C41.400 56.800 39.800 55 39.400 51.800L36.800 52.400L35.600 47.600L38 49.300L39.600 47L41.600 50.400C42 52 43.400 53 45 52.600Z', RED);
    shape(g, 'M54.200 63C58.600 64.600 59.600 69.400 57.600 73L56.400 69.800', null, RED, 1.3);
    shape(g, 'M61 77.800L61 46M57.400 44.500L57.400 49.200Q57.400 51 59.200 51L62.800 51Q64.600 51 64.600 49.200L64.600 44.500M61 43.500L61 51', null, RED, 1.5);
    disc(g, 48.6, 48.7, 0.6, YELLOW); disc(g, 51.4, 48.7, 0.6, YELLOW);
    // The ribbons.
    const top = 'M8.600 39.600C22 34.500 24 13.300 50 13.300C76 13.300 78 34.500 91.400 39.600', bottom = 'M14.400 67C27 71 29 87.300 50 87.300C71 87.300 73 71 85.600 67';
    for (const d of [top, bottom]) { shape(g, d, null, INK, 17.6); shape(g, d, null, YELLOW, 15.8); shape(g, d, null, RED, 13); }
    // A football on each side.
    for (const x of [9, 91]) {
      disc(g, x, 54.3, 9, INK); disc(g, x, 54.3, 8, YELLOW); disc(g, x, 54.3, 6.7, RED); disc(g, x, 54.3, 5.8, YELLOW);
      shape(g, `M${x - 5.6} 53Q${x} 55.600 ${x + 5.6} 53M${x - 2} 48.900Q${x - 0.6} 54.600 ${x - 2.4} 59.700M${x + 2.4} 49Q${x + 1.6} 54.600 ${x + 2.6} 59.600`, null, RED, 1);
    }
    ringText(g, 'MANCHESTER', 50, 51.4, 34.9, true, 10.6, 1.12, 1.25, YELLOW);
    ringText(g, 'UNITED', 50, 40.6, 49.9, false, 10.6, 1.12, 1.6, YELLOW);
  }
  const DRAW = { city, united };

  // size: the height in pixels, x and y: its middle.
  function badge(g, club, x, y, size) { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); DRAW[club](g); g.restore(); }

  // ---------------------------------------------------------------- Sponsors. x, y: the middle, wide: the width.
  // Fits a word to a width and undoes the slant of the typeface, which only comes in italics at this weight.
  function word(g, text, x, y, wide, tall, colour, font, upright) {
    g.save(); g.font = font.replace('$', '100px'); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = colour;
    const m = g.measureText(text), high = m.actualBoundingBoxAscent || 72, long = m.width;
    g.translate(x, y + tall / 2); g.scale(wide / long, tall / high); if (upright) g.transform(1, 0, 0.123, 1, 0, 0); g.fillText(text, 0, 0); g.restore();
  }
  const SPONSORS = {
    etihad(g, x, y, wide, colour) {
      const h = wide * 0.155;
      word(g, 'E T I H A D', x, y - h * 0.32, wide, h, colour, `600 $ ${FACE}`); word(g, 'A I R W A Y S', x, y + h * 0.78, wide * 0.62, h * 0.50, colour, `600 $ ${FACE}`);
    },
    teamviewer(g, x, y, wide, colour, back) {
      const r = wide * 0.085; g.save(); g.translate(x, y - r * 1.25);
      // Two arrows, away from each other.
      disc(g, 0, 0, r, colour); shape(g, `M${-r * 0.72} 0L${-r * 0.22} ${-r * 0.44}L${-r * 0.22} ${-r * 0.16}L${r * 0.22} ${-r * 0.16}L${r * 0.22} ${-r * 0.44}L${r * 0.72} 0L${r * 0.22} ${r * 0.44}L${r * 0.22} ${r * 0.16}L${-r * 0.22} ${r * 0.16}L${-r * 0.22} ${r * 0.44}Z`, back); g.restore();
      word(g, 'TeamViewer', x, y + r * 0.85, wide, wide * 0.145, colour, `700 $ ${PLAIN}`);
    },
    // A cat in mid-leap over the name.
    puma(g, x, y, wide, colour) {
      const k = wide / 100; g.save(); g.translate(x - wide * 0.49, y - 40 * k); g.scale(k, k); g.rotate(-0.24);
      shape(g, 'M101 8C98 4 93 3 89.500 5C87.500 2 85.500 2.500 86 6.500C80 10 74 11.500 68 13C56 16 45 15.500 35 20C27 23.500 20 29 13 27C7.500 25 6.500 18 10 11C4 16 1.500 26 7 31.500C13 37 22 35 29 31.500C29 37 23 43.500 15 48.500C13.500 49.500 14 52 16 52.500L25.500 54C27.500 49 33 45 38.500 41C42 38.500 44 36 45 33.500C52 34 59 32.500 64 29C69 34.500 77 38.500 86 38C89 37.500 90 35.500 88.500 33.500C82.500 33 78 30.500 75 26C78.500 23.500 82 20 84.500 17C89.500 18.500 95 18 98 15.500C100 14 102 11 101 8Z', colour);
      g.restore(); word(g, 'PUMA', x, y + 22 * k, wide * 0.92, wide * 0.30, colour, `italic 800 $ ${FACE}`, true);
    },
    // Three slanted bars, each taller than the last.
    adidas(g, x, y, wide, colour) {
      const k = wide / 100; g.save(); g.translate(x - wide / 2, y - 48 * k); g.scale(k, k);
      for (const [right, long] of [[36, 13], [68, 37], [100, 61]]) { const l = right - 24, ax = l - 0.5 * long, ay = 66 - 0.866 * long; shape(g, `M${right} 66L${l} 66L${ax} ${ay}L${ax + 18} ${ay - 10.4}Z`, colour); }
      g.restore(); word(g, 'adidas', x, y + 34 * k, wide * 0.98, wide * 0.26, colour, `700 $ ${PLAIN}`);
    }
  };
  const sponsor = (g, id, x, y, wide, colour, back) => SPONSORS[id](g, x, y, wide, colour, back);

  // ---------------------------------------------------------------- Shirts
  // The front of the kit as one picture, seen from the front: metres across and up on the player standing with arms out.
  const FRONT = Object.assign({ scale: 1365 }, PS.PRINT.front), BACK = Object.assign({ scale: 768 }, PS.PRINT.back);      // scale: pixels per metre
  const fronts = {};
  function front(kit) {
    const key = kit.club + kit.shirt; if (fronts[key]) return fronts[key];
    const club = PS.CLUBS[kit.club], c = document.createElement('canvas'), S = FRONT.scale; c.width = Math.round(FRONT.half * 2 * S); c.height = Math.round((FRONT.high - FRONT.low) * S);
    const g = c.getContext('2d'), X = x => (x + FRONT.half) * S, Y = y => (FRONT.high - y) * S;
    g.fillStyle = kit.shirt; g.fillRect(0, 0, c.width, Y(0.86)); g.fillStyle = kit.shorts; g.fillRect(0, Y(0.86), c.width, c.height);
    const ink = kit.print;
    // The badge over the heart, the maker on the other side, the sponsor across the chest.
    badge(g, kit.club, X(0.077), Y(1.372), 0.082 * S);
    sponsor(g, club.maker, X(-0.077), Y(1.374), 0.044 * S, ink, kit.shirt);
    sponsor(g, club.sponsor, X(0), Y(1.252), 0.235 * S, ink, kit.shirt);
    // Small ones on the shorts.
    badge(g, kit.club, X(0.118), Y(0.720), 0.044 * S);
    sponsor(g, club.maker, X(-0.118), Y(0.722), 0.030 * S, kit.shorts === '#f4f7fb' || kit.shorts === '#f6f6f4' ? '#15151a' : '#ffffff', kit.shorts);
    return fronts[key] = c;
  }
  // The back: a name and a big number, white on black; the shirt mixes in the colours.
  function back(c, name, number) {
    const S = BACK.scale, g = c.getContext('2d'), X = x => (x + BACK.half) * S, Y = y => (BACK.high - y) * S;
    c.width = Math.round(BACK.half * 2 * S); c.height = Math.round((BACK.high - BACK.low) * S);
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const digits = String(number); word(g, digits, X(0), Y(1.21), digits.length > 1 ? 0.215 * S : (digits === '1' ? 0.075 : 0.115) * S, 0.205 * S, '#fff', `italic 800 $ ${FACE}`, true);
    if (name) word(g, name, X(0), Y(1.372), Math.min(0.22, 0.034 * name.length) * S, 0.042 * S, '#fff', `italic 800 $ ${FACE}`, true);
  }

  // A picture of a badge for buttons and the scoreboard.
  const pictures = {};
  function picture(club, size) {
    const key = club + size; if (pictures[key]) return pictures[key];
    const c = document.createElement('canvas'); c.width = c.height = size; badge(c.getContext('2d'), club, size / 2, size / 2, size * 0.98);
    return pictures[key] = c.toDataURL();
  }

  PS.badges = { badge, sponsor, front, back, picture };
})(typeof window === 'undefined' ? globalThis : window);
