# motion-arcade

Browser 3D games (Three.js, TypeScript, Vite) steered by the player's body through the camera (MediaPipe Pose, on-device). UI language: Polish.

Full game design and stages: see `PLAN.md`. Tick stages off there as they are finished.

## Done
- `src/engine/motion.ts`: landmarks -> lean, crouch, jump, arms, hands, flaps, lunge (feet), hand pointer, calibration. Pure and tested.
- `src/engine/pose.ts` + worker: camera and tracking, falling back GPU worker -> CPU worker -> main thread. Each attempt needs a fresh worker: MediaPipe fails with "ModuleFactory not set" if initialised twice in one realm. Checked in the built app in Chromium with a fake camera (worker/GPU on software GL).
- `src/engine/keyboardPose.ts`: keyboard drives a synthetic skeleton through the same pipeline. `N` empties the frame.
- Reaction time is guarded by `tests/latency.test.ts`: jumps are recognised from upward speed, lean and crouch look 0.05 s ahead, Yeti Run forgives a jump or duck 0.2 s late (0.3 s on the easy route). `motion.hops` counts any quick push upwards before take-off; Yeti Run takes it for a jump only when a log is close. Hops of about 9 cm and hops from bent knees count too. MediaPipe's own smoothing adds only about 10 ms. `?debug` shows the delay from picture to pose.
- `src/engine/audio.ts`: synthesised sound and music. Not listened to yet.
- `src/games/yeti-run/`: two routes, `ROUTES.forest` and the easy `ROUTES.meadow` (Ośla łączka; own record `meadow`), each a `Route` with its shape and difficulty; `course.ts` + `sim.ts` are the rules (played by `dev/bot.ts` in tests); `world.ts` is the static slope, `fx.ts` snow and track, `view.ts` cameras, mirror and characters. The view only reads the sim.
- `src/games/ski-jump/`: `hill.ts` profiles (`HILLS.big` K110 at night, `HILLS.mammoth` K200 by day, `HILLS.giant` K400 at dusk, jumps past 500 m), `sim.ts` rules (tested), `view.ts` (one per hill; camera behind the back or `eyes`), `game.ts`. Uses models, sky, snow and fx from `yeti-run/`.
- `src/games/last-chance-keeper/`: `sim.ts` rules (tested), `models.ts` characters on one rig (`Person`), `stadium.ts`, `view.ts` (keeper's eyes, replays from the sim's `tape`), `game.ts`.
- `src/games/game.ts`: the `Game` interface between the shell and a game; each game's `game.ts` implements it (HUD, prompts, sounds, outcome).
- `src/engine/outdoors.ts`: day and night weather, sky and mountains baked once into a cube texture, lights, snow material. `src/engine/textures.ts`: snow, spruce and board textures drawn at start-up.
- `src/engine/stage.ts`: the shared renderer and automatic quality. Shadows and the Yeti mirror render on alternate frames; tracking is capped near 30/s to leave the GPU to the picture.
- `src/main.ts`: the shell: screen states, menu, calibration, pause, results. `src/ui/`: hand pointer (hold 1.1 s), camera preview, prompt figures.
- `public/models/pose.task`: built from Google's `@mediapipe/pose` npm files plus input metadata.
- `.github/workflows/pages.yml`: tests, builds and publishes `main`. Pages source must be GitHub Actions.

## Checking the look
- `npm run dev`, then `/dev/models.html` (all models; `?m=yeti&a=30`) and `/dev/view.html` (one frame; `?d=300`, `&until=air|trick|crash|eat|close|over`, `&idle`, `&shot=menu|intro`).
- In the app: `?debug` shows fps, tracking rate and motion values and exposes `window.arcade`; `?q=0.5` fixes the render scale (software GL); `?seed=7` fixes the course.

## To do
1. Player tested Yeti Run on a real phone: works, but reacted late; after the first rework the turns are better but jumps still felt late (small hops were missed); jumps reworked again, waiting for the player's verdict and the `opóźnienie` figure from `?debug`. Next: feedback on Wielki Lot and on lag, tune thresholds (stage 5). Look follows the player's reference photos: real daylight, blue sky, rocky peaks, sideways stance, helmet and goggles; ski jumping at night under floodlights. The turn (`motion.turns`, from shoulder width) is untested on a real person.
2. Last Chance Keeper is built but no real person has played it: tune `help`, `flight` and `reach` in its `sim.ts`. Same for flapping, telemark step and early push in Wielki Lot.
3. Then stage 9: Yeti Run routes Wioska and Lodowiec.

## Story
- Yeti Run: you ate the last oscypek, the Yeti had reserved it. Route 1 is the forest; village and glacier come later. Tricks: arms up = flip, arms wide = 360, turning sideways = 180 (rides backwards after), crouch in a big jump = grab, rails to slide. One arm up on the snow throws 5 cheeses to delay him.
- Wielki Lot: ski jumping contest judged by the Yeti, Babcia Halina and Owca Dolores.
- Last Chance Keeper: a sausage seller replaces the goalkeeper in the galactic final. Shooters: Babcia Halina, Robot RX-9, an alien with three balls, your own coach.
