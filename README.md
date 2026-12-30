# Penalty Shoot-out 3D

![A goalkeeper dives for the ball in a full stadium](icons/preview.jpg)

**Play it: https://cyberspy13.github.io/penalty-shootout-3d/**

A 3D football game for phones, tablets and computers. Be the goalkeeper against an AI penalty taker, or take the penalties yourself against an AI goalkeeper. Five shots a round.

Or play a whole match, Man City against Man United: pick your team and your position, and the AI plays everyone else.

## Penalties

| | Swipe | Tap | Keyboard |
|---|---|---|---|
| **Goalkeeper** | Swipe where you want to dive as the ball is kicked. Swipe diagonally for the corners. | Tap the spot you want to reach. | Arrow keys |
| **Penalty taker** | Swipe from the ball to where you want it to go. Faster is harder. Curve the swipe to bend it. | Press on the goal, hold for power, let go. | Arrow keys to aim, hold space for power |

On a computer, drag with the mouse instead of swiping. `Esc` opens the menu.

## Matches

| | Phone or tablet | Keyboard |
|---|---|---|
| **Run** | Slide your left thumb. Further out is a sprint. | Arrow keys or WASD, hold Shift to sprint |
| **Pass** | Point at a team mate and press Pass | X |
| **Ask for the ball** | Call, when your team has it | X |
| **Shoot** | Point at a corner, hold Shoot for power, let go | Hold space |
| **Tackle** | Tackle, or run into the player with the ball | Space |
| **Dive**, as the goalkeeper | Swipe on the right side of the screen | Space with an arrow key, or drag with the mouse |

You play one position for the whole match, which takes about six minutes. There are throw-ins, corners and goal kicks, but no fouls or offside. In goal, time slows down when a shot comes, and you have seven seconds to pass or kick the ball away once you hold it.

## Settings

- **Game:** penalties or a match.
- **Your team** and **your position**, for a match.
- **Play as:** goalkeeper or penalty taker, for penalties.
- **Shooting distance:** 6 to 35 metres. Drag the ball in the menu, or press the distance button during a round.
- **Controls:** swipe or tap, for penalties.
- **Difficulty:** easy, medium or hard. On hard you do not see where the ball will land.

Your settings, best scores and match results are kept on your own device.

On a phone, choose "Add to Home Screen" in the browser menu to play it full screen, like an app.

## For developers

There is nothing to install or build. Open `index.html`, or put the folder on any web server.

Run the tests with [Node](https://nodejs.org) 20 or newer:

```
node --test
```

| File | What it does |
|---|---|
| `js/config.js` | Sizes, kits and difficulty: the place to tweak the game |
| `js/physics.js` | How the ball flies, swerves, bounces and hits the net |
| `js/aim.js`, `js/ai.js` | What a swipe means, and what the computer decides |
| `js/duel.js` | One shot: ball against goalkeeper |
| `js/match.js` | A match: the rules, the clock, and what your buttons do |
| `js/tactics.js` | What the computer's players do in a match |
| `js/body.js`, `js/rig.js`, `js/moves.js`, `js/runner.js` | The players and how they move |
| `js/badges.js` | Club badges, sponsors and shirt printing |
| `js/stadium.js`, `js/goal.js`, `js/ball.js`, `js/target.js`, `js/words.js`, `js/letters.js` | Everything else you see |
| `js/world.js`, `js/game.js`, `js/matchday.js` | Cameras and lights, the penalties, and a match on screen |
| `js/input.js`, `js/pad.js`, `js/ui.js`, `js/audio.js` | Fingers and keys, menus, sound |

## Credits

[three.js](https://threejs.org) (MIT licence) and the [Barlow Condensed](https://github.com/jpt/barlow) typeface (SIL Open Font License). The players, stadium and sounds are all made in code.

This is a fan-made game. It is not connected to or approved by Manchester City, Manchester United, Etihad Airways, TeamViewer, Puma or adidas. Their names, badges and logos are their trademarks. The players are made up.
