# Motion Arcade: game design and roadmap

3D browser games steered by the player's body through the camera. No installation, and the camera picture never leaves the device.

**Devices:** phone and computer. TV through a laptop and HDMI; later a "phone is the camera, TV is the screen" mode.
**Style:** realistic mountains and grown-up proportions, with humour in the story. Interface in Polish and English, chosen from the browser's language.

## Shared by all games

- **Start:** a button that turns on camera and sound, with a short note on privacy.
- **Calibration:** the player stands straight; the game adapts to their height and distance and says how to stand better.
- **Hand menu:** a raised hand is the pointer, holding it still selects. Touch and mouse work too.
- **Preview:** a small picture of the player with the skeleton, in the corner.
- **Pause:** comes on by itself when the player leaves the frame.
- **Keyboard:** for testing, through the same motion logic.

## Game 1: Yeti Run

**Story:** in a mountain hut you eat the last *oscypek* (smoked sheep's cheese). It was reserved by the Yeti, who had waited for it all year. You grab a board and run.

| Player's move | In the game |
|---|---|
| Lean | Turn |
| Crouch | Ride faster, pass under a branch |
| Jump | Over a log. On a kicker it waits for the edge: more than twice as high as without a jump, and never lower |
| Both arms up in the air | Backflip |
| Arms wide in the air | Spin |
| One arm up on the snow | Throw 5 cheeses; the Yeti stops to eat |

**Rules:** a fall does not end the game, it only brings the Yeti closer. Points for distance, cheese, tricks, near misses and the lead at the finish. At the start of the route the player learns one move at a time and cannot lose.

**The chase:** what counts is the real distance, the one on the screen. From afar the Yeti throws snowballs: a red mark on the snow shows where one will land, more than a second ahead (longer on the Bunny Slope). A hit knocks the rider down and costs distance, a miss scores points. Only up close does he run up and strike with his paw from the left, the right or above, announced by the paw's shadow and a roar. Lean away or crouch. A blow from very close ends the ride. Cheese thrown at that moment ends the chase.

**View:** from behind; the character copies the player's arms. Outside a chase the Yeti is seen in the mirror. The stolen cheese is in the rider's backpack. Camera shake can be switched off.

**Clip:** after a ride, on request, the game makes a film of the best moments, landscape or portrait. It can be watched, downloaded, shared and deleted. The camera picture in the corner only after a separate yes. Nothing is uploaded.

**Routes:**

| Route | State | What is there |
|---|---|---|
| Bunny Slope | Done | Slower, no drops or sheep, single obstacles far apart. About 85 seconds |
| The Forest | Done | Trees, logs, branches, kickers, sheep. About 90 seconds |
| The Glacier | Done | Night and aurora, crevasses to jump, blocks of ice, the fastest Yeti. Later: blizzard, avalanche |
| Free Ride | Done | No Yeti and no obstacles: kickers, rails and tricks |
| The Village | Planned | Jumping over roofs, a highlander on a snowmobile |

**Endings:** at the finish the Yeti gives up a few metres behind the player; he only wanted to bring the cranberry sauce. When he catches the player, he wants to share. Two separate scenes, both can be skipped. Later: an endless ride as the Yeti.

**Leaving the piste:** four stretches have a drop on one side. Falling in costs the lead but does not end the game. Elsewhere safety nets line the piste; riding into one tangles the rider for a moment.

**Turns and rails:** turning the body sideways or backwards (best with a jump) is a 180, after which the rider goes backwards. A full turn is a 360. Crouching after take-off from a kicker is a grab. A rail is entered from its front end or jumped on to from the side; riding into its side is a fall. The rail carries the rider, a lean throws them off.

**The Yeti in a chase** never passes through things: he smashes the trees and ice blocks in his way, also visible in the mirror.

## Game 2: Giant Leap (*Wielki Lot*)

**Story:** a ski jumping contest judged by the Yeti, Grandma Halina and Dolores the Sheep.

| Player's move | In the game |
|---|---|
| Crouch | Start, and a low position on the in-run (faster) |
| Jump or straighten up at the edge | Take-off; timing counts. A jump gives the full push, straightening up about 70%. A little early is a shorter jump; far too early and the skis catch on the track: a fall on the in-run, no points. In the trial jump the player gets two more tries |
| Jump or flap when the air carries (the screen says when) | Rising air: a clearly longer flight |
| A short lean | Balance in gusts of wind. Arms are not needed, the skis open into a V by themselves |
| Flapping | Saves the balance and lifts a little, less with every beat; above 3 beats the judges take marks off |
| One foot forward just before the ground (or a crouch with arms out, when the feet are not in the picture) | Telemark, full marks |
| Crouch alone | Almost a telemark, half the bonus |

**Hills:** the Large Hill (K-110, at night), the Mammoth (K-200, by day, flights over 200 m) and the Colossus (K-400, at sunset, the best fly past 500 m). Each has its own record. The camera stays behind the jumper or looks through their eyes (chosen at the hill).

**Rules:** a trial jump with hints and no points, then 2 jumps; the sum of distance points and marks decides, against five rivals. Landing with a strong tilt is a fall: the jumper stays on the snow and the skis come off. A rival jumps before each of the player's turns (can be skipped). The crowd cheers or falls silent, Mietek and Bożena commentate. After the jump the player sees where the metres came from. To fly far: stay low until the edge, push off right at it, fly level, jump in rising air, bend the knees on landing.

## Game 3: Last Chance Keeper

**Story:** the final of the galactic championship. The goalkeeper is stuck in the toilet, so the coach points at the person selling sausages: you.

**Moves:** the gloves follow the hands, leaning is a dive, a jump reaches the high balls.

**Shooters:**
1. **Grandma Halina:** slow, but with spin.
2. **Robot RX-9:** shoots hard; a light gives the direction away.
3. **The Alien:** three balls, only one of them real. It glows gold at first, then the balls change places.
4. **The Coach:** the final, because they bet against their own team. Looks and points the opposite way to the shot.

**Rules:** 5 shots per shooter, 3 must be saved. Once per match a lost round can be replayed (the referee gets a sausage). A glove close to the ball is gently pulled towards it to make up for the camera's delay, and late in the flight a golden ring shows where the ball is heading. Points: a two-handed catch 150, fingertips 130, a parry 100, off the chest 80, plus a bonus for a streak.

**View:** from behind the goal, with a see-through keeper and both posts in the picture. The best saves are replayed in slow motion: the keeper pushes off, flies, catches and lands (can be skipped). At a keyboard the arrows lead the gloves across the goal.

## Stages

- [x] 1. Motion recognition, rules and course of Yeti Run, tests with a bot
- [x] 2. 3D view: terrain, sky, camera, mirror, snow, board track
- [x] 3. Screens: start, calibration, menu, results, pause
- [x] 4. Published on GitHub Pages: https://emenemssnk.github.io/motion-arcade/
- [ ] 5. **Player test with a real camera**, sensitivity tuning
- [x] 6. Smoothness, drops and better models in Yeti Run; second game: Giant Leap
- [x] 7. Graphics after the player's photos (daylight, mountains, snow, floodlit hill), 180 turn, grab, rails
- [x] 8. Last Chance Keeper
- [x] 8a. Yeti Run: chase, livelier characters and falls, ending, clip after the ride, English, new graphics (**not tested on a real camera and phone**)
- [x] 8b. Fixes after keyboard tests: solid rails and kickers, the Yeti smashes trees, the Glacier, new ski flights, keeper's dives and a new goal
- [x] 8c. Second keyboard test: the Yeti's snowballs and paw, nets and chairlift, jumping instruction and trial jump, the whole goal in the picture, galaxy, every character from Blender
- [x] 8d. Player's-eye audit: results and open decisions in [`docs/AUDIT.md`](docs/AUDIT.md)
- [x] 8e. Third keyboard test: falls on the in-run fixed, standing much slower, longer and clearer rising air, kickers that depend on the jump, start screen with all three games, settings with levels and the rivals' jumps
- [ ] 9. The Village and the endless ride
- [ ] 10. Extras: taking turns for two players, phone as the camera for a TV

**Stage 5 is done when** the player gets through the Forest without a keyboard, moves are recognised the first time, and the game runs smoothly on a phone.
