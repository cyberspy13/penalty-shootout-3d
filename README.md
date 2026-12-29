# Penalty Shoot-out 3D

![A goalkeeper dives for the ball in a full stadium](icons/preview.jpg)

**Play it: https://cyberspy13.github.io/penalty-shootout-3d/**

A 3D football game for phones, tablets and computers. Be the goalkeeper against an AI penalty taker, or take the penalties yourself against an AI goalkeeper. Five shots a round.

## How to play

| | Swipe | Tap | Keyboard |
|---|---|---|---|
| **Goalkeeper** | Swipe where you want to dive as the ball is kicked. Swipe diagonally for the corners. | Tap the spot you want to reach. | Arrow keys |
| **Penalty taker** | Swipe from the ball to where you want it to go. Faster is harder. Curve the swipe to bend it. | Press on the goal, hold for power, let go. | Arrow keys to aim, hold space for power |

On a computer, drag with the mouse instead of swiping. `Esc` opens the menu.

## Settings

- **Play as:** goalkeeper or penalty taker.
- **Shooting distance:** 6 to 35 metres. Drag the ball in the menu, or press the distance button during a round.
- **Controls:** swipe or tap.
- **Difficulty:** easy, medium or hard. On hard you do not see where the ball will land.

Your settings and best scores are kept on your own device.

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
| `js/body.js`, `js/rig.js`, `js/moves.js` | The players and how they move |
| `js/stadium.js`, `js/goal.js`, `js/ball.js`, `js/target.js`, `js/words.js`, `js/letters.js` | Everything else you see |
| `js/world.js`, `js/game.js` | Cameras and lights, and the game itself |
| `js/input.js`, `js/ui.js`, `js/audio.js` | Fingers and keys, menus, sound |

## Credits

[three.js](https://threejs.org) (MIT licence) and the [Barlow Condensed](https://github.com/jpt/barlow) typeface (SIL Open Font License). The players, stadium and sounds are all made in code.
