# Keyplanet

A 3D touch typing game built with three.js. You ride a bicycle around a tiny planet covered in giant keycaps, and every letter you type brings it to life.

## Run it

Needs Node.js, plus an internet connection for three.js and the font (both load from a CDN).

```
node serve.js
```

Then open http://localhost:5173.

## How to play

- **Story ride:** type short story chapters that use the whole keyboard.
- **Home row:** beginner mode with real words from the middle row.
- **Golden words:** type one (`whale`, `rainbow`, `rocket`) and it appears in the sky.
- **Flying:** 20 correct keys in a row gives the bike wings.
- **Planet danger:** pick a minimum speed and accuracy. Stay below it for 8 seconds, or finish a lap below it, and the planet is destroyed. The default is Peaceful, with no limits.

Each finger owns a strip of land, so a patchy strip shows which finger needs practice.

## Code

| File | What it does |
| --- | --- |
| `js/main.js` | Game state, input, camera and HUD |
| `js/planet.js` | Keycap terrain, typing road and everything that grows |
| `js/scenery.js` | Sky, clouds, rider and particles |
| `js/typing.js` | Finger map, stories and word lists |
| `js/wonders.js` | What the golden words summon |
| `js/targets.js` | Speed and accuracy targets |
| `js/doom.js` | The planet destruction sequence |
| `js/audio.js` | Synthesised sounds |
