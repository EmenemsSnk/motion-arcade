# motion-arcade

Browser 3D games (Three.js, TypeScript, Vite) steered by the player's body through the camera (MediaPipe Pose, on-device). UI language: Polish.

Full game design and stages: see `PLAN.md`. Tick stages off there as they are finished.

## Done
- `src/engine/motion.ts`: landmarks -> lean, crouch, jump, arms, hand pointer, calibration. Pure and tested.
- `src/engine/pose.ts` + worker: camera and tracking, falling back GPU worker -> CPU worker -> main thread. Each attempt needs a fresh worker: MediaPipe fails with "ModuleFactory not set" if initialised twice in one realm. Not yet run in a browser inside the app.
- `src/engine/keyboardPose.ts`: keyboard drives a synthetic skeleton through the same pipeline.
- `src/engine/audio.ts`: synthesised sound and music. Not listened to yet.
- `src/games/yeti-run/course.ts`, `sim.ts`: course and rules, played by a bot in tests.
- `src/games/yeti-run/models.ts`: low-poly models. Not rendered or reviewed yet.
- `public/models/pose.task`: built from Google's `@mediapipe/pose` npm files plus input metadata; detected a person in a test photo in Chromium (CPU).

## To do
1. Yeti Run view: terrain, sunset sky, chase camera, rear-view mirror with the Yeti, snow, trail.
2. Screens: camera start, calibration, hand-operated menu, HUD, results, pause when the player leaves the frame.
3. `index.html`, `src/main.ts`, styles; check in phone and desktop sizes.
4. GitHub Pages workflow (Pages source: GitHub Actions).
5. Player tests on a real camera, tune thresholds. Then the second game, Last Chance Keeper.

## Story
- Yeti Run: you ate the last oscypek, the Yeti had reserved it. Route 1 is the forest; village and glacier come later. Tricks: arms up = flip, arms wide = spin. One arm up on the snow throws 5 cheeses to delay him.
- Last Chance Keeper: a sausage seller replaces the goalkeeper in the galactic final. Shooters: Babcia Halina, Robot RX-9, an alien with three balls, your own coach.
