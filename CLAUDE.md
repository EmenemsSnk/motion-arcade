# motion-arcade

Browser 3D games (Three.js, TypeScript, Vite) steered by the player's body through the camera (MediaPipe Pose, on-device). UI language: Polish.

Full game design and stages: see `PLAN.md`. Tick stages off there as they are finished.

## Done
- `src/engine/motion.ts`: landmarks -> lean, crouch, jump, arms, hand pointer, calibration. Pure and tested.
- `src/engine/pose.ts` + worker: camera and tracking, falling back GPU worker -> CPU worker -> main thread. Each attempt needs a fresh worker: MediaPipe fails with "ModuleFactory not set" if initialised twice in one realm. Checked in the built app in Chromium with a fake camera (worker/GPU on software GL).
- `src/engine/keyboardPose.ts`: keyboard drives a synthetic skeleton through the same pipeline. `N` empties the frame.
- `src/engine/audio.ts`: synthesised sound and music. Not listened to yet.
- `src/games/yeti-run/`: `course.ts` + `sim.ts` are the rules (played by `dev/bot.ts` in tests); `world.ts` is the static slope, `fx.ts` snow and track, `view.ts` cameras, mirror and characters. The view only reads the sim.
- `src/main.ts`: screen states and game loop. `src/ui/`: hand pointer (hold 1.1 s), camera preview, prompt figures.
- `public/models/pose.task`: built from Google's `@mediapipe/pose` npm files plus input metadata.
- `.github/workflows/pages.yml`: tests, builds and publishes `main`. Pages source must be GitHub Actions.

## Checking the look
- `npm run dev`, then `/dev/models.html` (all models; `?m=yeti&a=30`) and `/dev/view.html` (one frame; `?d=300`, `&until=air|trick|crash|eat|close|over`, `&idle`, `&shot=menu|intro`).
- In the app: `?debug` shows fps, tracking rate and motion values and exposes `window.arcade`; `?q=0.5` fixes the render scale (software GL); `?seed=7` fixes the course.

## To do
1. Player tests on a real camera, tune thresholds (stage 5). Real GPU speed on phones is unknown.
2. Then the second game, Last Chance Keeper. Do not start it before the player has tested Yeti Run.

## Story
- Yeti Run: you ate the last oscypek, the Yeti had reserved it. Route 1 is the forest; village and glacier come later. Tricks: arms up = flip, arms wide = spin. One arm up on the snow throws 5 cheeses to delay him.
- Last Chance Keeper: a sausage seller replaces the goalkeeper in the galactic final. Shooters: Babcia Halina, Robot RX-9, an alien with three balls, your own coach.
