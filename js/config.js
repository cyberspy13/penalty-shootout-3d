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
})(typeof window === 'undefined' ? globalThis : window);
