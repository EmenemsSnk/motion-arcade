# Motion Arcade

**Three 3D browser games you play with your whole body.** Your webcam or phone camera is the controller: lean to steer, crouch to go faster, jump to jump. Nothing to install, and the camera picture never leaves your device.

### [▶ Play it in your browser](https://emenemssnk.github.io/motion-arcade/)

No camera at hand? Choose *Try it with a keyboard* on the first screen.

![Yeti Run: a red mark on the snow shows where the next snowball will land](docs/img/snowball.webp)

This is a personal playground project: how far can a game go with only a browser, a camera and code?

## The games

### Yeti Run
You ate the last smoked cheese in the mountain hut. It was reserved, by a Yeti. Grab a snowboard and run. From afar he throws snowballs; up close he uses his paw. There are four ways down: an easy slope, a forest, a glacier at night, and a free ride with kickers and rails but no Yeti.

![A backflip off a kicker](docs/img/trick.webp)

### Giant Leap
A ski jumping contest on three hills, from a sensible K-110 to a colossal K-400. A guided trial jump teaches the basics, then two jumps count. Your rivals include the Yeti, a robot and a sheep, and two commentators have opinions about everything. All three games have an easy, a normal and a hard level.

| Large Hill | Mammoth |
|---|---|
| ![Ski jumping at night](docs/img/large-hill.webp) | ![Ski flying by day](docs/img/mammoth.webp) |

### Last Chance Keeper
It is the galactic final and the goalkeeper is stuck in the toilet. The coach points at the nearest sausage seller: you. Your hands are the gloves. Four shooters, five shots each, save three to go through.

| The save | Robot RX-9 |
|---|---|
| ![A diving save, in the replay](docs/img/keeper-save.webp) | ![The robot shooter](docs/img/robot.webp) |

## Controls

| Move | Yeti Run | Giant Leap | Last Chance Keeper | Keyboard |
|---|---|---|---|---|
| Lean | Steer | Balance in the wind | Dive | `←` `→` |
| Crouch | Ride faster, duck under branches, grab in the air | Low position on the in-run, soft landing | | `↓` |
| Jump | Over logs, off kickers | Take off, catch rising air | Reach high balls | `Space` |
| Both arms up | Backflip | | Gloves follow your hands | `↑` |
| Arms wide | 360 spin | | | `E` |
| One arm up | Throw cheese at the Yeti | | | `Q` |
| Turn sideways | 180 spin | | | `R` |
| Flap your arms | | Steady yourself | | `G` |
| One foot forward | | Telemark landing | | `F` |

In Last Chance Keeper the arrow keys move both gloves directly.

Put the screen at about belly height and step back roughly 2 metres, so the camera sees you from head to hips (and your feet, if there is room).

## How it works

```mermaid
flowchart LR
  A[Camera] --> B[MediaPipe Pose<br>in a web worker]
  K[Keyboard] --> P[Synthetic skeleton]
  B --> C[motion.ts<br>lean, crouch, jump, hands]
  P --> C
  C --> D[sim.ts<br>game rules, no rendering]
  D --> E[view.ts<br>Three.js picture]
```

- **On-device tracking.** Pose detection runs in a worker and falls back from GPU to CPU to the main thread. The model and its runtime are served with the game, not from a third party.
- **Made for laggy input.** A camera is slower than a button. Jumps are recognised from upward speed before the player peaks, leaning is predicted slightly ahead, and the rules forgive a late jump. A test guards the reaction time.
- **Rules apart from the picture.** Each game's rules are plain TypeScript with no rendering. Bots play whole runs in the tests, and the highlight clip is made by replaying recorded moves through the same rules.
- **One pipeline for the keyboard too.** Keys move a synthetic skeleton through the real motion code, so testing with keys tests the actual game.
- **Characters from code.** The cast is modelled by Python scripts in Blender: distance fields, a small cloth solver, then baked down to light meshes for phones. See [`blender/`](blender/README.md).
- **Adaptive quality.** Glow, resolution and shadows step down by themselves when the frame rate drops.
- **Two languages.** Everything is in English and Polish, and a test fails if a text lacks either.

**Built with** TypeScript, Three.js, MediaPipe Tasks Vision, Vite, Vitest and Blender.

## Privacy

There is no server, account or analytics. Video is processed in the browser tab and is never uploaded. Your face appears in a highlight clip only if you say yes, and that clip is also made on your device.

## Run it locally

You need Node.js 24 (the version used in CI).

```bash
npm ci
npm run dev
```

Open the address it prints. Browsers allow camera access on `localhost` and over HTTPS only.

```bash
npm test         # rules, motion recognition and bots playing whole games
npm run build    # type check and production build in dist/
```

Handy in the address bar: `?lang=en`, `?debug` (frame rate, tracking rate and motion values), `?seed=7` (the same course every time), `?test=chase&auto` (a bot rides straight into a chase).

## Project layout

| Path | What is there |
|---|---|
| `src/engine/` | Camera, motion recognition, renderer, weather, sound |
| `src/games/` | One folder per game: rules, view and glue |
| `src/ui/` | Hand pointer, language, prompts |
| `tests/` | Unit tests and bots |
| `dev/` | Pages that show one model or one moment of a game |
| `blender/` | Scripts that make the characters |
| [`PLAN.md`](PLAN.md) | Game design and roadmap |
| [`docs/AUDIT.md`](docs/AUDIT.md) | Player's-eye audit: what made no sense, what changed, what is still open |

Every push to `main` is tested, built and published to GitHub Pages.

## Status

All three games can be played from start to finish. Yeti Run has been tried with a real phone camera; the other two have mostly been tested with a keyboard, so their body controls still need tuning. A village route and a two-player mode are on the [roadmap](PLAN.md#stages).

## Credits

Trees, rock, bark and snow grain are based on CC0 scans from [Poly Haven](https://polyhaven.com) ([details](src/assets/README.md)). Body tracking by [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). Characters, music and sound effects are made for this project.
