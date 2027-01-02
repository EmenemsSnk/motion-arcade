# motion-arcade

Browser 3D games (Three.js, TypeScript, Vite) steered by the player's body through the camera (MediaPipe Pose, on-device). UI in Polish and English.

Full game design and stages: see `PLAN.md`. Tick stages off there as they are finished. `docs/AUDIT.md` is the next round of work. `README.md` is for visitors (the repository is public, a portfolio piece): keep it true.

Everything in the repository is written in English: documents, comments, commit messages. Only the game itself has Polish next to English.

## Done
- `src/engine/motion.ts`: landmarks -> lean, crouch, jump, arms, hands, flaps, lunge (feet), hand pointer, calibration. Pure and tested.
- `src/engine/pose.ts` + worker: camera and tracking, falling back GPU worker -> CPU worker -> main thread. Each attempt needs a fresh worker: MediaPipe fails with "ModuleFactory not set" if initialised twice in one realm. Checked in the built app in Chromium with a fake camera (worker/GPU on software GL).
- `src/engine/keyboardPose.ts`: keyboard drives a synthetic skeleton through the same pipeline. `N` empties the frame.
- Reaction time is guarded by `tests/latency.test.ts`: jumps are recognised from upward speed, lean and crouch look 0.05 s ahead, Yeti Run forgives a jump or duck 0.2 s late (0.3 s on the easy route). `motion.hops` counts any quick push upwards before take-off; Yeti Run takes it for a jump only when a log is close. Hops of about 9 cm and hops from bent knees count too. MediaPipe's own smoothing adds only about 10 ms. `?debug` shows the delay from picture to pose.
- `src/engine/audio.ts`: synthesised sound and music. Not listened to yet.
- `src/games/yeti-run/`: `ROUTES.forest`, `ROUTES.glacier` (night, aurora, crevasses `crack`, ice blocks; `ice.ts`), the easy `ROUTES.meadow` (Bunny Slope) and `ROUTES.park` (Free Ride: `free`, no Yeti, no obstacles, kickers and rails only), each with its own record; each a `Route` with its shape and difficulty; `course.ts` + `sim.ts` are the rules (played by `bot.ts` in tests and in `&auto`); `world.ts` is the static slope, `fx.ts` spray, mist, track, scarf and speed streaks, `view.ts` cameras, mirror and characters, `yeti.ts` the Yeti and his moods. The view only reads the sim.
  - A missed log or branch stops the rider on the spot (`trip`, `sim.stuck`); for `mercy` seconds a late jump or duck still saves it, then it is a crash. Never let the rider pass through while waiting.
  - Rails and kickers are solid from the side (`tests/solid.test.ts`): on to a rail from its front end or by a jump, else a fall. In a chase the Yeti smashes trees and ice in his way (`ambush` in `view.ts`), never passes through them.
  - The Yeti attacks by his real distance, and `sim.gap` is what the screen shows; it never jumps. Further than `NEAR` he throws snowballs (`sim.lob`: marked on the snow at least 1.4 s before, clear slope around, a hit is a crash by `snowball`); closer, he runs up and uses his paw (`sim.chase`: enter, warn, strike, exit), and a blow taken from very close ends the ride. `Route.chases` are clear stretches with a whole volley. One fall with him further than `NEAR` never ends the ride. The edges are soft during both (`tests/chase.test.ts`). `#shakes` switches camera shake off.
  - Safety nets (`netted`, `NET` in `course.ts`) line the piste except over drops, in caves and by the huts: riding into one is a crash by `net`, the rider hangs in it for `TANGLE` seconds and is let back on the piste. The chairlift runs between two stations; a chair's place depends only on time, never on the rider.
  - Endings: at the finish the rider has won and the Yeti gives up a few metres short (the player disliked it looking like a catch); when caught, first the blow and the fall, then he picks the rider up; no fork, no bib (the player's wish); in `view.ts` (`ENDING`) and `game.ts` (captions); `#skip` skips.
  - Clip: `tape.ts` records moves during the ride and picks the highlights, `reel.ts` replays the sim from the tape and films it afterwards, so riding and tracking pay nothing. MP4 where the browser can, else WebM; the feature hides where recording is missing. The player's face only after a separate yes, asked again each visit. Nothing is uploaded.
- `src/games/ski-jump/`: `hill.ts` profiles and landscape (`HILLS.big` K110 at night, `HILLS.mammoth` K200 by day, `HILLS.giant` K400 at dusk, good jumps past 490 m), `sim.ts` rules (tested), `view.ts` (one per hill; camera behind the back or `eyes`), `talk.ts` what the commentators say, `game.ts`. Uses models, sky, snow and fx from `yeti-run/`.
  - Arms do nothing in the air (the player found raising them pointless): skis open into a V by themselves. Distance comes from the crouch, the moment of take-off, balance and `updraft` windows caught with a hop or a flap; `Jump.parts` explains it to the player.
  - A contest is a trial jump (`sim.trial`: guided step by step, a marker shows when to push off, no points) and `ROUNDS` = 2 that count; "again" skips the trial. `src/ui/howto.ts` is the instruction (camera and keyboard versions): shown by itself before the first jump ever, then under "How to jump" on the hills and in a pause.
  - A fall stays a fall: `tumble()` and loose skis until the marks. Rivals (`RivalJump`) jump with the same physics before the player's turn.
- `src/ui/speaker.ts`: commentary read aloud only by voices installed on the device (`localService`); nothing is sent out.
- `src/games/last-chance-keeper/`: `sim.ts` rules (tested), `models.ts` characters on one rig (`Person`; limbs never stretch), `stadium.ts`, `galaxy.ts` (ringed planet, moons, nebula, ships), `view.ts` (camera behind the goal with both posts in the picture, the keeper see-through in play (`Ghost`), his body led by the gloves (`guarding`), replays), `keys.ts` (at a keyboard the arrows lead the gloves), `game.ts`.
  - The replay has two shots (`TAKES`, `sim.take`, `sim.moment`): from behind the goal, running on from play, then from the pitch. `diving(ball, moment, hand)` in `models.ts` stages a whole dive from where the ball met the gloves (`sim.met3`, `sim.moment`), not from the recorded hands, because those only reach out (`tests/dive.test.ts`).
- `src/games/game.ts`: the `Game` interface between the shell and a game; each game's `game.ts` implements it (HUD, prompts, sounds, outcome; `skippable`/`cut()` for what `#skip` and Enter skip).
- `src/ui/i18n.ts`: `L(pl, en)` in code, `data-en` in `index.html`, `paint()` for lettering drawn on textures. Every new text needs both languages (`tests/language.test.ts`). `?lang=en`.
- `src/engine/post.ts`: glow and colour grading, computers only; `stage.adapt` drops it first, before sharpness and shadows. Phones get the glow baked into the sky.
- `src/engine/nature.ts`: spruces, boulder, bark and snow grain from Poly Haven scans (CC0, `src/assets/README.md`). A tree is one picture that turns to the viewer and to the sun, with baked normals; `plant()` draws a wood in one call. Ask for pictures before the first frame, never inside `onBeforeCompile`.
- Look: the player wants it realistic, not childlike: muted clothes, grown-up proportions, grey-skinned white-haired Yeti. The snowboarder and the Yeti come from Blender scripts (`blender/README.md`), the files in `src/assets/rider|yeti/`; `src/engine/skin.ts` hangs them on the joints the code moves (`body.ts`, `yeti.ts` repeat the rest pose), `stir()` lets cloth and hair move in the wind. Meshes are empty until their file has come. Everybody else who plays comes from `blender/cast.py`: `src/games/cast.ts` (`cast(name)`, `headOf`, `tinted` suit), worn by `ski-jump/jumper.ts` (one suit, five rivals with their own colours and heads; the Yeti's head is cut out of his model) and by `Person` in the keeper's `models.ts`. They share the snowboarder's rest pose (`restPose()`). Files load with their game; `dressed()` in `skin.ts` tells when all have come. Only the crowd, the sheep and the props are still drawn in code (`softMat`).
- `src/engine/outdoors.ts`: day and night weather, sky and mountains baked once into a cube texture, lights, snow material; `MORNING` (low sun, sea of clouds) is Yeti Run's. The numbers in its snow shader are compiled in, so a material patched with `onBeforeCompile` needs its own `customProgramCacheKey`. `src/engine/textures.ts`: snow, spruce and board textures drawn at start-up.
- `src/engine/stage.ts`: the shared renderer and automatic quality. Shadows and the Yeti mirror render on alternate frames; tracking is capped near 30/s to leave the GPU to the picture.
- `src/main.ts`: the shell: screen states, menu, calibration, pause, results. `src/ui/`: hand pointer (hold 1.1 s), camera preview, prompt figures.
- `public/models/pose.task`: built from Google's `@mediapipe/pose` npm files plus input metadata.
- `.github/workflows/pages.yml`: tests, builds and publishes `main`. Pages source must be GitHub Actions.

## Checking the look
- `npm run dev`, then `/dev/models.html` (all models; `?m=yeti&a=30`) and `/dev/view.html` (one frame; `?d=300`, `&until=air|trick|carve|crash|fall|enter|warn|strike|eat|close|over`, `&route=meadow`, `&idle`, `&shot=menu|intro`).
- `/dev/jump.html` and `/dev/keeper.html`: one moment of a ski jump or of the match; the options are listed in each file.
- `tests/keys.test.ts` plays every game from key presses through the real tracker to the result.
- The clip is filmed only when the player presses `#makeClip` on the results.
- Straight into a scene: `?test=chase` (snowballs), `?test=paw`, `?test=finale`, `?test=clip` (ride, then the clip); add `&auto` to let the bot ride without a camera (a clip made this way is silent until the page has been clicked), `&route=meadow`.
- In the app: `?debug` shows fps, tracking rate and motion values and exposes `window.arcade`; `?q=0.5` fixes the render scale (software GL); `?seed=7` fixes the course.

## To do
1. Player tested Yeti Run on a real phone: works, but reacted late; after the first rework the turns are better but jumps still felt late (small hops were missed); jumps reworked again, waiting for the player's verdict and the delay figure from `?debug`. Next: feedback on Giant Leap and on lag, tune thresholds (stage 5). Look follows the player's reference photos: real daylight, blue sky, rocky peaks, sideways stance, helmet and goggles; ski jumping at night under floodlights. The turn (`motion.turns`, from shoulder width) is untested on a real person.
2. Last Chance Keeper is built but no real person has played it: tune `help`, `flight` and `reach` in its `sim.ts`. Same for flapping, telemark step and early push in Giant Leap.
3. Untested on real hardware: dodging the Yeti with the body, sound by ear, frame rate and glow on a real GPU, recording, sharing and MP4 sound on iPhone and Android.
4. Then stage 9: Yeti Run route The Village.
5. The Blender cast (jumper, rivals, keeper, shooters) waits for the player's verdict.

## Story
- Yeti Run: you ate the last oscypek, the Yeti had reserved it. Route 1 is the forest; the glacier is built, the village comes later. At the end it turns out that the Yeti only wanted you to share. Tricks: arms up = flip, arms wide = 360, turning sideways = 180 (rides backwards after), crouch in a big jump = grab, rails to slide. One arm up on the snow throws 5 cheeses to delay him.
- Giant Leap (Wielki Lot in Polish): ski jumping contest judged by the Yeti, Grandma Halina and Dolores the Sheep.
- Last Chance Keeper: a sausage seller replaces the goalkeeper in the galactic final. Shooters: Grandma Halina, Robot RX-9, an alien with three balls, your own coach.
