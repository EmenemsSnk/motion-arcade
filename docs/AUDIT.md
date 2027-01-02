# Player's-eye audit

Looking at the games from the outside, like somebody playing them for the first time, with numbers from players made of code. **Status: done.** Sections 1 to 3 are the results, section 4 is what waits for the player's decision, and the method is kept below for the next round.

## 1. The four known problems

| | Before | Now | Test |
|---|---|---|---|
| A1. Standing on the in-run was almost as fast as crouching | Large Hill: 2 km/h slower, 9 m shorter | 10 km/h slower and 43 m shorter. Mammoth 15 km/h, 112 m; Colossus 28 km/h, 273 m | `tests/jump.test.ts` |
| A2. Jumping far too early had no consequence | A hop, then riding on | Up to about 0.7 s early: shorter and shorter. Earlier: the skis catch, a fall on the in-run, no points. The trial jump gives two more tries and says why | `tests/jump.test.ts` |
| A3. A jump on a kicker made the flight smaller | 1.5 m instead of 3.5 m | The jump waits for the edge: 5.4 m instead of 3.5 m. Early or up to 0.3 s late helps less, and it is never lower than without a jump | `tests/solid.test.ts` |
| A4. Straightening up counted as a full take-off | Same length as a jump | 70% of the push. A jump seen just after the body rises still gives the full push | `tests/jump.test.ts` |

## 2. Findings

High and medium ones are fixed unless it says otherwise.

| Severity | What the player saw | Evidence | What changed |
|---|---|---|---|
| High | Yeti Run: a jump off a kicker did not *look* high | The camera rose with the rider, who stayed at the same place on the screen at 0 m and at 7 m | The rider climbs in the picture, and a soft shadow right below shows the height |
| High | Yeti Run: crouching all the way was simply better | 74 s instead of 90 s and twice the lead; on the Bunny Slope holding one key won 20 rides of 20 | After about 3 s of crouching the speed it gives fades, 4 s upright bring it back; a deep crouch steers worse. A hint says so |
| High | Yeti Run: hopping on the spot with arms up beat real riding | 19,000 points instead of 5,500 | Without a kicker, rail or obstacle each repeat of a trick pays half, down to nothing |
| High | Last Chance Keeper: standing with arms spread won | 8 matches of 20 | Only hands that move towards the ball are helped. Standing still now wins none; a keeper who goes for the ball loses nothing |
| High | Giant Leap: on Colossus not jumping was as good as jumping | 520 m against 515 m | Straightening for the push no longer brakes, and on the flying hills a poor take-off costs more |
| Medium | On a phone held sideways the last buttons of the menu were cut off, and a hand cannot scroll | 844 x 390 | Menus are tighter on low screens |
| Medium | The English menu text was cut off at 1280 x 720 | Screenshot | Shorter text |
| Medium | A pause in goal or on the hill said "Ride on" and talked about the Yeti | Screenshot | Each game has its own text |
| Medium | "Jump right at the edge: 29 m" read like an instruction | Screenshot | "(29 m lost)" |
| Medium | Lying in the net at the very top, the Yeti waited for ever | 95 s to be caught | After a minute he stops waiting |
| Low | The number of metres a tilted flight costs is large on Colossus (about 130 m without any steering) | Table below | Left as it is |

**Checked and in order:** snowballs always hit whoever stands still and can be dodged from every place on the piste; nobody crashed within 0.9 s of landing from a kicker in 260 rides per route; following the wrong ball or the feint costs a slower keeper about half of the shots on that rival; no ball in the goal was within reach of a glove; no errors in the console on any screen visited.

**What a mistake costs in Giant Leap** (average of 24 jumps, place in the contest in brackets):

| | Large Hill | Mammoth | Colossus |
|---|---|---|---|
| Everything right | 141 m (1.1) | 255 m (1.1) | 529 m (1.2) |
| No rising air | 131 m (3.3) | 222 m (2.7) | 464 m (2.9) |
| Jump 0.3 s early | 135 m (2.3) | 231 m (2.2) | 505 m (1.8) |
| Straightening up instead of a jump | 136 m (2.0) | 235 m (2.0) | 507 m (1.7) |
| Half a crouch | 122 m (4.0) | 177 m (4.3) | 325 m (5.0) |
| Standing | 98 m (5.4) | 125 m (6.0) | 214 m (6.0) |
| No steering in the air | 135 m (3.3), 7 falls | 213 m (4.1), 9 falls | 405 m (4.3), 9 falls |

## 3. Not checked

Everything here was measured in code and in a browser without a real graphics card. Nobody has tried the new rules with a real camera, and sound has not been listened to. On screen, the results of a whole match and a whole contest were checked only by tests.

## 4. For the player to decide

1. ~~Is the crouch too heavy on the in-run?~~ Decided: the player wants standing to cost more. Whoever stands all the way now lands at about 36 m on the Large Hill (a good jump: 140 m).
2. **How long should the legs last in Yeti Run?** About 3 s at full speed now. Real squats tire by themselves, so for camera play it could be longer than at the keyboard.
3. **Is the Yeti dangerous enough?** A rider with one or two falls still finishes about 45 m ahead of him, as far as one without any.
4. **Is the keeper too easy for quick players?** Whoever reacts within 0.6 s stops nearly everything. It waits for a test with a real body.
5. **Is the biggest kicker in Free Ride too big?** With a perfect jump the rider goes up about 15 m (about 7 m without a jump).
6. **Should Yeti Run and the keeper end with a tip,** like the jumps do ("where the metres went")? Today they only list results.

### Changed after the audit

The player tested the jumps at the keyboard and found what the audit had missed. The tables above show the state before these changes.

- An early push with the crouch key still held was not seen at all, and a fall close to the edge threw the jumper off it. The audit's players fed the rules directly, without the keyboard, so they never met the first one. Now any push from about 0.4 s before the edge is a fall (`tests/keys.test.ts`).
- Rising air lasted 1 s and came without a picture of how long was left. Now 2.4 s with a bar, caught with a jump or raised arms, and the screen says how many metres it gave.
- Riding over a kicker without a jump went two thirds as high as a perfect jump. Now less than half, and the timing is judged on the screen.
- Three levels exist, so points 2 to 4 can also be answered by changing a level instead of the normal game.

## 5. Method: what to look for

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

## 6. Method: how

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
