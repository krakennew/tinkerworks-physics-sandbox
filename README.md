# Tinkerworks — Build & Break Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/krakennew/tinkerworks-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/krakennew/tinkerworks-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original build-and-break physics sandbox game for the make.fun bounty
**“Make the best physics sandbox game”** (`best-physics-sandbox-game-20261129-0300`).

## Play it

Serve `game/` with any static server and open `index.html` in desktop
Chrome — no build step, no network requests, everything is local files:

```sh
python3 -m http.server --directory game 8080
```

## How it plays

Drag parts from the toolbar onto the grid and build structures out of a
verlet physics simulation written for this game (no physics library):

- **Beam** — a wooden strut between two points; bends, then **snaps** when
  its strain passes the breaking point. Stressed beams glow amber, then red.
- **Plank** — a stiff board that holds its shape until it is really overloaded.
- **Ball / Wheel** — bouncy steel balls and rolling wheels.
- **Rope** — a chain of links that pulls but never pushes; hang swings and
  suspensions from it.
- **Bolt** — a fixed anchor point. Hang ropes and beams from it.
- **Erase** — remove a part (refunds half its cost).

Gravity pulls everything down; **gusts** push sideways (G), and the **quake**
button (Q) shakes the ground. Every part costs build points against the
challenge budget, so a bridge has to be both strong *and* cheap.

## Challenges (with a score each)

1. **Bridge the Gap** — span the chasm and roll the test ball to the far side.
2. **Ring Shot** — build a ramp and launch the ball through the golden ring.
3. **Quake Tower** — build a tower on the platform, then survive the quake.
4. **Free Play** — no goal, just build, break and watch it tumble.

Press **TEST** (or Space) to run the simulation; press it again to go back
to building. Keys `1–7` pick tools, `R` snaps drags to 45°, `C` clears,
`M` mutes the WebAudio synth sounds (all sounds are generated in code —
no audio files).

## Screenshots

The four shots in `screenshots/` are real renders of this game's own code
in headless Chrome (`?shot=build|collapse|flight|win` stages each scene
deterministically from the same seed):

1. `1-build.png` — a bridge half-built, toolbar and drag preview visible.
2. `2-collapse.png` — a tower mid-collapse in the quake, debris flying.
3. `3-flight.png` — a wheel cart mid-flight off a ramp toward the ring.
4. `4-win.png` — the bridge complete, ball across, score banner.

## Files

- `game/index.html` + `game/src/*.js` — the game (canvas 2D, ES modules).
  One clear job per file: `rng.js` seeded RNG, `physics.js` verlet core,
  `parts.js` part factory, `challenges.js` goals and scoring, `audio.js`
  WebAudio synth, `input.js` mouse/keyboard + toolbar geometry,
  `render.js` all drawing, `shots.js` deterministic screenshot scenes,
  `main.js` bootstrap, loop and interaction.
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `screenshots/` — the four real renders above.

## License

MIT — see `LICENSE`.
