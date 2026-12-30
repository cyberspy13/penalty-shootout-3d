// Sizes, colours and difficulty. Everything you are likely to want to tweak lives here.
//
// Directions used everywhere: the goal line is z = 0, the pitch runs towards +z,
// the inside of the goal is -z, x runs along the goal line and y is up. Units are metres.
(function (root) {
  const PS = root.PS = root.PS || {};

  PS.GOAL = {
    half: 3.66,          // half of the 7.32 m between the posts
    height: 2.44,        // underside of the crossbar
    post: 0.06,          // post radius
    depthTop: 1.15,      // how far back the net goes at the top...
    depthBottom: 2.1     // ...and on the ground
  };

  PS.BALL = { r: 0.11 };

  PS.PITCH = {
    halfWidth: 34, length: 105,
    boards: 7.5,         // advertising boards, this far behind each goal line
    boardHeight: 0.95,
    standStart: 10.5,    // first row of seats, this far behind each goal line
    standSlope: 0.56     // rise per metre going back
  };

  PS.SHOTS_PER_ROUND = 5;

  PS.DISTANCE = { min: 6, max: 35, step: 0.5, start: 11 };

  // Names for the distances people recognise.
  PS.distanceName = function (d) {
    if (d < 9) return 'close range';
    if (d < 10.5) return 'inside the spot';
    if (d <= 11.5) return 'penalty spot';
    if (d < 16) return 'inside the box';
    if (d <= 17) return 'edge of the box';
    if (d < 23) return 'free kick';
    if (d < 30) return 'long range';
    return 'screamer';
  };

  PS.LEVELS = {
    easy: {
      // You in goal
      flight: 1.3,         // seconds from the kick to the line, from the penalty spot
      hands: 0.5,          // how far your gloves adjust to the ball by themselves (m)
      reach: 0.07,         // extra size of your gloves and body (m)
      marker: 0.0,         // when the landing ring shows, as a share of the flight
      corner: 0.55,        // how close to the posts the AI dares to aim (0 to 1)
      wayward: 0.05,       // chance that the AI misses the goal on its own
      switchSide: 0.1,     // chance that the AI punishes a dive made too early
      // AI in goal
      steady: 0.45,        // shots aimed this close outside the posts are pulled back in (m)
      aiReaction: 0.44, aiDive: 1.32, aiRead: 0.42, aiHands: 0.10, aiReach: 0.0, aiError: 0.55
    },
    medium: {
      flight: 0.96, hands: 0.2, reach: 0.03, marker: 0.3, corner: 0.78, wayward: 0.05, switchSide: 0.6,
      steady: 0.2, aiReaction: 0.34, aiDive: 1.12, aiRead: 0.54, aiHands: 0.20, aiReach: 0.02, aiError: 0.36
    },
    hard: {
      flight: 0.84, hands: 0.12, reach: 0.01, marker: 2, corner: 0.95, wayward: 0.04, switchSide: 0.92,
      steady: 0, aiReaction: 0.26, aiDive: 0.96, aiRead: 0.66, aiHands: 0.22, aiReach: 0.04, aiError: 0.29
    }
  };

  // Kits. "you" is always yellow-green, whichever role you play.
  PS.KITS = {
    you: { shirt: '#d4f01e', shirt2: '#b4d400', print: '#16241c', shorts: '#16241c', socks: '#d4f01e', trim: '#16241c', boots: '#f4f7ff', glove: '#ff5a36', palm: '#f3f4ee' },
    ai:  { shirt: '#e8274b', shirt2: '#a80f35', print: '#ffffff', shorts: '#ffffff', socks: '#e8274b', trim: '#ffffff', boots: '#1d2333', glove: '#2b6bff', palm: '#eef1f6' },
    ref: { shirt: '#20242e', shirt2: '#20242e', print: '#20242e', shorts: '#14171e', socks: '#14171e', trim: '#ffd23b', boots: '#0c0d10', glove: '#000000', palm: '#000000' }
  };

  // The AI team: five different takers, one for each penalty.
  PS.AI_TEAM = [
    { name: 'PIXEL',  number: 9,  skin: '#8a5a3c', hair: '#17110d', style: 'fade',  boots: '#ffd23b' },
    { name: 'TURBO',  number: 7,  skin: '#e8b48f', hair: '#b06a2c', style: 'swept', boots: '#29d3ff' },
    { name: 'BYTE',   number: 10, skin: '#5c3a27', hair: '#0e0b0a', style: 'afro',  boots: '#f4f7ff' },
    { name: 'VECTOR', number: 11, skin: '#d9a07a', hair: '#2a1a12', style: 'short', boots: '#7dff5a' },
    { name: 'LOGIC',  number: 8,  skin: '#f0c6a4', hair: '#e6cf8f', style: 'swept', boots: '#ff7a1a' }
  ];
  PS.AI_KEEPER = { name: 'FIREWALL', number: 1, skin: '#d9a07a', hair: '#1a1310', style: 'short', boots: '#1d2333' };
  PS.YOU_KEEPER = { name: 'YOU', number: 1, skin: '#e0ab86', hair: '#3a2317', style: 'swept', boots: '#f4f7ff' };
  PS.YOU_SHOOTER = { name: 'YOU', number: 10, skin: '#e0ab86', hair: '#3a2317', style: 'swept', boots: '#f4f7ff' };

  // ---- The match ----

  // How a match plays. Speeds are in metres per second.
  PS.MATCH = {
    half: 150,             // seconds of play in each half; the clock on the scoreboard still counts to 90 minutes
    walk: 1.8, jog: 4.6, run: 7.1, sprint: 8.8,
    withBall: 0.88,        // how much slower you are with the ball at your feet
    grip: 17,              // how quickly players speed up and turn (metres per second, per second)
    grass: 0.4,            // how much the grass slows a rolling ball; penalties use 1
    windup: 0.15,          // seconds from deciding to kick until the ball leaves
    keep: 7,               // seconds you may hold the ball in goal before it is kicked away
    eager: 2.2,            // how readily the computer's players shoot
    inGoal: 3.2,           // the same when you are in goal, so that both goalkeepers have something to do
    slowest: 0.13,         // a shot from close by slows time down to this at most
    // The other team. Your team mates play on "medium", or on "hard" too when you are in goal and depend on them.
    // think: seconds between decisions. tackle: chance to win the ball. pass, shot: how far they are off (1 is normal).
    // react, slow, error, hands: the goalkeeper's reaction (s), dive (1 is quickest), judgement (m) and reach (m).
    // slowdown: how long a shot takes to reach you in goal at least, in seconds.
    levels: {
      easy:   { pace: 0.94, think: 0.42, tackle: 0.24, pass: 1.4, shot: 1.35, react: 0.36, slow: 1.26, error: 0.42, hands: 0.10, slowdown: 1.40 },
      medium: { pace: 1.00, think: 0.30, tackle: 0.36, pass: 1.0, shot: 1.0, react: 0.27, slow: 1.08, error: 0.26, hands: 0.20, slowdown: 0.90 },
      hard:   { pace: 1.04, think: 0.20, tackle: 0.46, pass: 0.7, shot: 0.7, react: 0.20, slow: 0.97, error: 0.18, hands: 0.26, slowdown: 0.68 }
    }
  };

  // Eleven positions, 4-3-3. wide: -1 is the left touchline, 1 the right one, as you look at the other goal.
  // line: how far forward they play compared with the rest of the team. start: where they stand at kick-off (0 is their own goal line, 1 the other).
  PS.FORMATION = [
    { id: 'GK',  tag: 'GK', name: 'Goalkeeper',           number: 1,  wide: 0,     line: -1,    start: 0.02 },
    { id: 'RB',  tag: 'RB', name: 'Right back',           number: 2,  wide: 0.72,  line: -0.52, start: 0.23 },
    { id: 'RCB', tag: 'CB', name: 'Centre back',          number: 5,  wide: 0.25,  line: -0.72, start: 0.19 },
    { id: 'LCB', tag: 'CB', name: 'Centre back',          number: 6,  wide: -0.25, line: -0.72, start: 0.19 },
    { id: 'LB',  tag: 'LB', name: 'Left back',            number: 3,  wide: -0.72, line: -0.52, start: 0.23 },
    { id: 'DM',  tag: 'DM', name: 'Defensive midfielder', number: 4,  wide: 0,     line: -0.22, start: 0.33 },
    { id: 'RCM', tag: 'CM', name: 'Midfielder',           number: 8,  wide: 0.36,  line: 0.10,  start: 0.41 },
    { id: 'LCM', tag: 'CM', name: 'Midfielder',           number: 10, wide: -0.36, line: 0.10,  start: 0.41 },
    { id: 'RW',  tag: 'RW', name: 'Right winger',         number: 7,  wide: 0.78,  line: 0.62,  start: 0.475 },
    { id: 'ST',  tag: 'ST', name: 'Striker',              number: 9,  wide: 0,     line: 0.80,  start: 0.44 },
    { id: 'LW',  tag: 'LW', name: 'Left winger',          number: 11, wide: -0.78, line: 0.62,  start: 0.475 }
  ];

  // The printed parts of a club kit, in metres on a player standing with arms out: the front from the shorts up, and the back.
  PS.PRINT = { front: { half: 0.1875, low: 0.63, high: 1.53 }, back: { half: 0.17, low: 1.0, high: 1.5 } };

  // The two clubs. Their badges, sponsors and kit makers are drawn in badges.js.
  PS.CLUBS = {
    city: {
      name: 'Man City', short: 'City', colour: '#79c2f2', deep: '#1f5f92', ink: '#0b2347', sponsor: 'etihad', maker: 'puma',
      kit:    { club: 'city', shirt: '#79c2f2', shirt2: '#79c2f2', print: '#0b2347', shorts: '#f4f7fb', socks: '#79c2f2', trim: '#0b2347', boots: '#f4f7ff', glove: '#ffffff', palm: '#ffffff' },
      keeper: { club: 'city', shirt: '#b9ea2f', shirt2: '#b9ea2f', print: '#14301a', shorts: '#14301a', socks: '#b9ea2f', trim: '#14301a', boots: '#f4f7ff', glove: '#1b2a4d', palm: '#f3f4ee' }
    },
    united: {
      name: 'Man United', short: 'United', colour: '#d8202c', deep: '#7c0f18', ink: '#ffffff', sponsor: 'teamviewer', maker: 'adidas',
      kit:    { club: 'united', shirt: '#d8202c', shirt2: '#d8202c', print: '#ffffff', shorts: '#f6f6f4', socks: '#17171b', trim: '#ffffff', boots: '#1d2333', glove: '#ffffff', palm: '#ffffff' },
      keeper: { club: 'united', shirt: '#6b3fc0', shirt2: '#6b3fc0', print: '#ffffff', shorts: '#2a1a55', socks: '#6b3fc0', trim: '#ffffff', boots: '#f4f7ff', glove: '#ffd23b', palm: '#f3f4ee' }
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
