# Player's-eye audit: plan

Status: **planned, not started.** Nothing below has been fixed yet.

The question is not "does the code do what it was written to do?" but "would somebody playing this find it makes sense?". Every action should have an effect the player can see, in the direction they expect, and large enough to matter.

## 1. Already confirmed

Reported by the player, then measured by driving the game's own rules (`JumpSim`, `Sim`) with fixed inputs. Ski jump figures: seed 3, trial jump, balance kept by the script. Kicker figures: approach at 20 m/s, seeds 1 to 4.

### A1. Standing on the in-run is almost as fast as crouching (Giant Leap)

| Hill | Speed at the edge, crouched | Standing | Length, crouched | Standing |
|---|---|---|---|---|
| Large Hill | 98.6 km/h | 96.4 km/h | 132.5 m | 123 m |
| Mammoth | 114.2 km/h | 110.8 km/h | 229 m | 195.5 m |
| Colossus | 140.7 km/h | 134.1 km/h | 482 m | 380.5 m |

- **Cause:** `slideOn` in `ski-jump/sim.ts` adds only 0.0004 of drag for standing, on top of 0.0024.
- **Fix:** much more drag when upright, scaled by how low the player sits and for how long. Target on the Large Hill: at least 10 km/h slower and about 30 m shorter when standing all the way; the speed on screen must visibly stall when the player stands up.
- **Watch out:** `ideal()` and the rivals use the same formula. Rivals crouch only part of the way, so their results will drop and need retuning.
- **Test:** on every hill, more crouching never gives less speed, and standing stays below the target.

### A2. Pushing off far too early has no real consequence (Giant Leap)

Pushing off 1 or 2 seconds before the edge lifts the jumper half a metre; they land back on the track, lose about 5 km/h and ride on as if nothing had happened, still reaching 79 to 80.5 m on the Large Hill. A real jumper would crash.

- **Cause:** deliberate, in `run()` and `kick()`: a "second try" that was meant to be kind to camera players.
- **Fix, by how early the push comes:** up to 0.25 s, a shorter jump, as now; 0.25 to 0.6 s, off the track early and a clearly poor flight; earlier, the skis catch on landing and the jumper falls on the in-run. That jump scores nothing. In the trial jump the player falls too, is told why, and starts again from the gate.
- **Watch out:** a camera can mistake getting into the crouch for a jump. Ignore pushes in the first 1.5 s after the gate, and never count `motion.hops` here, only full jumps.
- **Needs:** a fall on the in-run in `view.ts` (sliding down the track, loose skis), lines for the commentators, and an updated instruction in `howto.ts`.
- **Test:** replaces the one in `tests/jump.test.ts` that expects a second try.

### A3. Jumping on a kicker usually makes the jump smaller (Yeti Run)

| When the player jumps | Forest: height | Time in the air | Distance |
|---|---|---|---|
| Not at all | 3.5 m | 1.5 s | 28 m |
| 0.05 s before the edge | 3.8 m | 1.5 s | 30 m |
| 0.2, 0.35 or 0.6 s before the edge | **1.5 m** | 1.0 s | 19 m |

The Bunny Slope and Free Ride behave the same way (Free Ride: 4.7 m without a jump, 5.0 m with a perfect one, 1.5 m with an early one).

- **Cause:** in `yeti-run/sim.ts` any jump on the snow launches an ordinary hop at once, also on the kicker, so the rider leaves it before the edge and the kicker never fires. The bonus for a well-timed jump is also too small to notice.
- **Fix:** while riding up a kicker, remember the jump and use it at the edge. Target: with a good jump at least 1.5 times as high as without one, a little less when early, never less than riding straight over. A jump up to 0.2 s after the edge should still add to the height, because of camera lag.
- **Watch out:** higher jumps land further away. `course.ts` must keep the landing clear, and bots must still finish every route.
- **Test:** for every route and every moment of the jump, the result is never worse than not jumping.

### A4. Standing up at the edge counts as a full take-off (Giant Leap)

Releasing the crouch at the edge, without jumping, gave 133 m; a well-timed jump gave 132.5 m. This is meant to help camera players, but at the keyboard the jump key then does nothing.

- **Fix:** straightening up alone gives about 70% of the push, a jump the full one.
- **Check first** that a real jump seen by the camera is not split into "stood up" and then "jumped", which would cost honest players.

## 2. What to look for

Each item is a question, not a known bug. Answer it with numbers or pictures.

**All games**
- Does every move in the instructions have a visible effect? Does doing it *badly* have a worse one?
- Is there a way of playing that wins without playing: doing nothing, holding one key, pressing everything?
- Do hints, captions, commentary and the results table agree with what happened?
- Is the text in both languages correct, and does it fit on a phone?
- After pause, retry, language change and leaving for the menu, does anything stay from before?
- Do the results explain how to do better?

**Yeti Run**
- Is crouching all the way simply better? It should have a price.
- Do tricks pay off against the risk? Are there spots where a trick cannot be finished?
- Snowballs: can they always be dodged from every position, and never by standing still?
- Does losing and regaining the lead feel fair? Does cheese help enough to be worth saving?
- Do height, shadow, sound and camera together show how big a jump is?
- Nets, drops, rails and kickers: what happens at every angle and speed?

**Giant Leap**
- How many metres are worth the crouch, take-off, balance and rising air? None should be negligible and none should decide alone.
- Does the "where the metres came from" table match the real differences?
- Is the trial jump scored and described like the real ones?
- Do the rivals' results look believable next to the hill and to their own jumps on screen?
- Landing: can a fall or a telemark be told apart, and is the reason clear?

**Last Chance Keeper**
- How many shots does a keeper save who never moves, or who only holds one direction?
- Is each shooter harder than the one before, and does their trick (spin, light, three balls, feint) really matter?
- Does the ball ever look saved but count as a goal, or the other way round?
- Does the golden ring come early enough to help, and late enough not to play for you?

## 3. How

1. **Players made of code.** For each game: passive, perfect, average with 0.2 s lag, early, late, button masher, one key held. Run each over 20 seeds and every route, hill or shooter, without rendering, and print one table per game.
2. **Sweeps.** For each timed action, move the moment in steps of 0.05 s and plot the result. It should rise towards the best moment and fall after it, without jumps or flat stretches.
3. **Watching.** Film strips of the bot's ride, jump and match through the `dev/` pages and the built app: desktop, phone portrait and landscape. Look at them as somebody seeing the game for the first time.
4. **Keyboard run** through every screen of the built app, with errors in the console treated as findings.
5. **A list of findings** in this file: what the player sees, evidence, cause, severity, proposed fix.

| Severity | Meaning | In this round |
|---|---|---|
| High | Breaks the sense of the game or can be exploited | Fix |
| Medium | Confusing or unconvincing | Fix if small, otherwise propose |
| Low | Cosmetic | List |
| Taste | A design choice | Ask the player |

## 4. Order of work

1. Fix A1, A2 and A4 together, as they share one balance, then retune the rivals.
2. Fix A3, then check landings on every route.
3. Turn the code players and sweeps into permanent tests where they are fast.
4. Audit the three games with section 2, write down the findings, and only then fix the high ones.
5. Film strips and the full check again; update the instruction, hints, `PLAN.md` and this file.

## 5. Ground rules

- Work on a branch, one commit per fix. Publishing waits for the player's approval.
- Rules stay in `sim.ts` without rendering; the view only reads them. Every changed rule gets a test.
- `tests/latency.test.ts` must keep passing, and nothing may become harder for camera players just to suit the keyboard.
- No new features, routes or characters in this round.
- Done when A1 to A4 meet their targets, every question in section 2 has an answer, all tests and the build pass, and the open decisions are listed for the player.
