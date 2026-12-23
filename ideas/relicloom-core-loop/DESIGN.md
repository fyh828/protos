# RelicLoom: Core Loop

**Status:** prototype
**Created:** 2026-12-19
**Play:** https://fyh828.github.io/protos/ideas/relicloom-core-loop/
**Pitch:** Repair small clockwork creatures by fitting gears, cranks and cams onto square shafts, test-running the machine until it moves the way it should, then waking it up.

## The idea

RelicLoom is a 3D mechanical puzzle game. Each level is a small machine on a workbench: a standing backplate with square shafts sticking out of it, a power source (a hand crank or a wind-up key) on one shaft, and an output object such as a pinwheel, a hammer and bell, a little walking robot or a flower. Some shaft positions are empty slots. A tray in front holds loose parts at their real size. The player fits parts onto slots, turns the power source to test the machine, watches what actually happens, takes parts off again and tries something else, until the output moves the way the goal asks. Then a small glowing orb appears; clicking it sends it along the drive train into the object, which comes alive, and a card says what the world has gained ("世界有了：陪伴").

The loop under test is **observe → assemble → test-run → disassemble → awaken**. The key constraint is that slots never hint at what goes in them: no colors, icons, silhouettes or size rings. Every slot is the same dark collar on a square shaft, and every part has a square hole, so "square hole on square shaft" explains all placement. What makes a part right or wrong is physical and visible: gear teeth have to touch to drive, a part that would hit something when turning will not go on, a cam pushes a follower, a crank drags a connecting rod. Success is judged only on the output's behavior (direction, speed, rhythm, reach, phase), never on "does it turn". Distractor parts are designed to fit and to make the machine move wrongly, so the player has to reason from what they see instead of trying combinations until one is accepted.

The question the prototype answers is: can a player with no mechanical background fix a machine by looking and test-running alone, with no hints from the slots, and does the awakening feel worth it? The plan splits that into six hypotheses: parts and slots are readable from shape (H1), pick → preview → place → run needs no teaching (H2), one wrong run is enough to say what is wrong (H3), distractors are solved by reasoning rather than exhaustive search (H4), concepts from the tutorial levels transfer to the story levels (H5), and the awakening feels meaningful (H6).

The full game is planned as 15 story chapters, each a creature the player builds (robot, mechanical hand, flower, water wheel, bee, orrery, bird, fish, butterfly, music box, clock, sensing core, world controller, the first robot again, and finally a free creation). The player is never told who they are; the only character on screen is a small spirit, shown here as a light orb. Later chapters add P1/P2 parts (bevel gears, belts, racks, four-bar linkages, ratchets, escapements, worm gears, program drums and punch cards); electrical parts are replaced by mechanical equivalents. The world starts desaturated and regains color as creatures are woken. This prototype builds 4 neutral tutorial levels, 3 story levels (chapters 1, 3 and 6), and a bonus free-play level (chapter 15), using 11 parts.

## Core loop

1. **Observe**: read the goal card, optionally press 看目标 to watch a pale ivory demo of the output moving correctly (it takes the place of the real output; the solution parts stay hidden), orbit the camera.
2. **Assemble**: pick a part from the tray, move it to a slot (cyan preview = fits, red = does not, with the reason), press R to turn it 90°, click to place.
3. **Test-run**: click the power source or press Space. A light pulse runs along the drive chain and stops where it breaks; after the level's judged number of input turns, the goal card ticks or crosses each condition with a countable observation.
4. **Disassemble / adjust**: click a mounted part to take it back into the hand; the machine snaps back to its start pose. Swap parts or orientations and run again.
5. **Awaken**: once a run meets the goal, the machine keeps turning and an orb appears above the power source; click it to wake the object.

A level usually goes around steps 2–4 several times. One loop is 20–60 seconds; a level takes 1–10 minutes. The repair level (L6) starts with a wrong machine already assembled, so the player enters the loop at step 3.

## Rules and systems

### Units, coordinates and layers

- Length unit u (about 1 cm on screen). The backplate is the plane z = 0; the camera looks at its front (+z).
- Shaft positions (x, y) are given per level. Parts sit in layers counted forward from the plate: layer k has its center at z = 0.3 + 0.5k and is 0.4 thick. Shafts are square, half-width 0.15, and run through every layer.
- Angles are in turns, counterclockwise as seen from the front is positive. The power shaft always turns clockwise: ω = −1 per input turn. A part's `rot` (0/90/180/270) is its own counterclockwise turn on the shaft. A crank at rot 0 and θ = 0 points up (+y).
- Input speed 0.5 turns per second; holding Shift triples it.

### Parts (P0)

| id | Name in game | Key numbers | Sweep radius R |
|---|---|---|---|
| gear_z8 / z12 / z16 / z24 | 齿轮 · 8/12/16/24 齿 | module 0.25: pitch radius r = z × 0.25 ÷ 2 (1.0 / 1.5 / 2.0 / 3.0), tip radius ro = r + 0.25 | ro |
| crank_s / m / l | 曲柄 · 短/中/长 | pin radius rc = 0.5 / 1.0 / 1.5 | rc + 0.3 |
| cam_egg | 凸轮 · 蛋形 | base radius rb = 1.0, lift h = 0.8, one rise and fall per turn, no pause | 1.8 |
| cam_double | 凸轮 · 双峰 | rb 1.0, h 0.8, two rises per turn | 1.8 |
| cam_dwell | 凸轮 · 停歇 | rb 1.0, h 0.8: rise 25% of the turn, hold at top 30%, fall 25%, rest at bottom 20% | 1.8 |
| cam_dwell_small | 凸轮 · 小停歇 | same as dwell with h 0.4 | 1.4 |

Every part is 0.4 thick and occupies one layer. Any two gears can mesh because they share one module. Orientation only matters for cranks and cams; gears count as one orientation. Cam profiles f(u), u in [0, 1): egg = (1 − cos 2πu)/2; double = (1 − cos 4πu)/2; dwell = (1 − cos(πu/0.25))/2 for u < 0.25, 1 for u < 0.55, (1 + cos(π(u − 0.55)/0.25))/2 for u < 0.80, else 0.

Each level also has fixed structure the player never places: backplate, shafts, fixed gears, connecting rods, followers, legs.

### Readability rules

1. A slot is one layer position on a shaft, drawn as a dark collar. It says "something can go here", nothing more. No empty slot may be hidden: from the default camera at least a quarter of every empty collar is visible. That is why the camera looks from 13° left and 24° above, and why the pinwheel, sun and moon stand on a spindle in front of their shaft.
2. Colors are reserved for interaction state: cyan = hover / legal preview, red = illegal / jammed, gold = success / awakening. Parts themselves are brass or steel, assigned at random from a seed, with no link to right or wrong.
3. Tray parts lie flat at real size, each in its own outlined cell, so every outline and tooth can be read from the default camera. Their order is shuffled with the level id as the seed, never "solution first"; small neighbours may share a column to save width.
4. Hovering a part shows its name and spec (for example 齿轮 · 16 齿). This is an A/B switch, `showSpecs`, on by default. With it off, tooltips are hidden and rejection messages use generic names (齿轮, 曲柄, 凸轮).

### Placement legality

When the player tries to place a part, the already-mounted parts plus the candidate are checked as a whole, in the θ = 0 pose. Rules, with d the distance between two shafts:

1. **Occupied**: one part per slot. Message: 这里已经有零件了.
2. **Two gears in the same layer**: |d − (r1 + r2)| ≤ 0.02 means they mesh (legal). Otherwise d < ro1 + ro2 + 0.10 means the teeth collide (illegal: 和{part}的齿撞在一起了). Otherwise they do not touch.
3. **Any other pair in the same layer**: d < R1 + R2 + 0.10 means they would hit while turning (illegal: 转起来会撞到{part}).
4. **Part against another shaft** (shafts pass through all layers): d < R + 0.15 + 0.05 is illegal (会碰到旁边的轴).
5. **Followers**, checked only in their own layer: a non-cam part on the follower's own shaft and layer with R > d0 blocks it (会顶住从动杆); a cam whose lift h exceeds the follower's travel is illegal (凸轮太高，从动杆顶到头了); a part on another shaft whose center is closer than R + 0.10 to the follower's line segment (from d0 to d0 + travel + 1.0 along the follower direction) blocks it.
6. Parts in different layers never collide with each other (shafts excepted).

### Kinematics

No physics engine: every motion is a fixed function of the input angle θ (in input turns).

1. A shaft is a rigid body; every part on it turns with it.
2. Two meshing gears in the same layer form an edge: ω_b = −ω_a × z_a ÷ z_b.
3. Breadth-first search from the power shaft (ω = −1). If a shaft is reached with two different values (difference > 1e-9), the machine is **jammed**: the whole connected train stops. The conflicting edge plus each end's path back to the power shaft is the conflict loop, which flashes red.
4. Shafts not connected to power stand still.
5. Driven parts are sampled 720 times per input turn:
   - **Slider (crank-slider, L4)**: φ = 2π(0.25 + rot/360 + k·θ) − axis; x = rc·cos φ + √(L² − (rc·sin φ)²), with k the crank shaft's ω and L the rod length. With no crank on the slot the rod hangs loose and x = L.
   - **Follower (cam, L6/L8)**: u = axisDeg/360 − (rot/360 + k·θ); lift = max(0, rb + h·f(u mod 1) − d0).
   - **Leg (L5)**: the foot follows the crank pin, angle rot/360 + k·θ. A leg with no crank hangs still.
6. Stopping a run returns every shaft to θ = 0 within 0.3 s.
7. Dynamic jams (hitting a limit mid-motion) are out of scope and do not occur in these levels.

### Goals and judging

Each level is judged once, when the input reaches `evalInputRevs` turns, over a window of evalInputRevs × 720 samples. A goal is a list of predicates:

| Predicate | Passes when |
|---|---|
| turns(shaft) | not jammed and the shaft's ω ≠ 0 |
| ratio(shaft, value, tol, dir) | abs(ω) within tol of value; dir same/opposite also requires that direction relative to power |
| direction(shaft, dir) | turning, in that direction relative to power |
| sliderMax(driven, min, max) | slider moves and its maximum x in the window is within [min, max] |
| gait(legs, rcMin, rcMax, phaseDeg) | both legs have cranks and the leg shaft turns; both rc in range; (left rot − right rot) mod 360 = phaseDeg |
| cycles(driven, perInputRevs, count) | abs(cam shaft ω) × peaks (double 2, others 1) × perInputRevs = count |
| peakLift(driven, min) | maximum lift in the window ≥ min |
| dwell(driven, above, minFraction) | share of samples with lift ≥ above is ≥ minFraction |
| free(drivens) | not jammed and those driven parts move |

"Moves" means max − min over the window > 1e-6 for a slider or follower, and "has a crank and the shaft turns" for a leg. Every run falls into one category: **jam**; **success** (all predicates pass); **runsWrong** (some shaft other than power turns, or some driven part moves); **idle** (everything else).

### Feedback tiers (URL `fb`, default 1)

- **F0**: only the machine itself. No pulse, no result lines.
- **F1**: when the run starts, a light pulse flows along the drive chain (breadth-first tree from the power shaft) and stops where it breaks; ends glow. After the judged turns, the goal card ticks or crosses each predicate with a countable observation, for example 摇 1 圈，风车转了 1 圈（目标 3 圈）. On a jam the pulse is red, stops on the conflict loop and leaves a red impact star there; the card says 卡死了：齿轮互相顶住，谁也转不动.
- **F2**: F1 plus one symptom sentence that describes what happened, never what to do, for example 花开到最大时没有停留 or 有两条路线要求转盘往相反方向转.

When any output has a counter (L2, L7), floating labels show live turn counts for the input and each counted output.

### Output objects

- **Pinwheel** (L1, L2): folded paper, blue and green vanes with cream backs, on a brass spindle. **Arrow dial** (L3): a clock-like face with one hand, and a fixed blue arrow around it showing the target direction.
- **Hammer and bell** (L4): the slider is a wooden mallet on two rails; the bell face is at x = 4.0, a hit counts at x ≥ 3.9 and rings.
- **Robot** (L5): domed head, hollow ring body so the cranks stay visible, legs hang from the two crank pins through hip guides, feet walk on a small treadmill. Behavior from the two legs' crank radius and orientation difference Δ: same rc and Δ = 180° walks forward with alternating steps (success also needs rc = 1.0); Δ = 0° hops in place; Δ = 90°/270° staggers slowly; different rc limps in circles; one crank only hops on one leg; no cranks: the shaft turns, the legs hang. Waking it turns its head to the camera.
- **Flower** (L6, L8): a pink water lily; the follower pushes the stem; petal angle = 75° × min(lift ÷ 0.8, 1), the green sepals open slightly wider.
- **Sun and moon discs** (L7): sleeping faces with a dark bead on the rim to count turns by, each with a turn counter. They open their eyes when woken.

### Levels

Power is always on shaft P, clockwise. "Expected" lists: all configurations / legal / success / runs but wrong / only power turns / jam. The validator enumerates every configuration (each slot empty or one part from tray + initial pool, identical parts not distinguished, cranks and cams in 4 orientations, gears in 1) and must reproduce these numbers exactly.

**L1 咬合 (mesh).** Goal: 让右边的小风车转起来。 P (0,0) hand crank + fixed 8-tooth gear; slot s1 on S1 (3,0); O (6,0) fixed 8-tooth gear + pinwheel. Tray: 8, 16, 24 teeth. Solution s1 = 16 (pinwheel same speed and direction as the crank). 8 fits but leaves gaps (only the crank turns); 24 hits both gears' teeth and the next shaft. Expected 4 / 3 / 1 / 0 / 2 / 0.

**L2 快与慢 (ratio).** Goal: 摇柄转 1 圈，风车要转 3 圈。 P (0,0) slot p0; O (4,0) slot o0 + pinwheel with counter. Tray: 8, 16, 16, 24. Solution p0 24 / o0 8 (×3). 8/24 gives ×1/3; 16/16 gives ×1; 16/8 leaves a gap; 24/16 collides. Expected 14 / 12 / 1 / 2 / 9 / 0.

**L3 方向 (direction).** Goal: 让右边的转盘按箭头方向转 (counterclockwise, opposite to the crank). P (0,0) fixed 16; O (6,0) fixed 16 + arrow dial; short-path slot s1 (3,0); long-path slots s2 (1.5, 3.1623), s3 (4.5, 3.1623). Tray: 8, 12, 12. Solution s2 = s3 = 12 with s1 empty (three meshes, counterclockwise). s1 = 8 turns it the wrong way; all three filled jams; only s2 spins alone; s1 = 12 or s2 = 8 collides. The only level whose solution leaves a slot empty. Expected 19 / 8 / 1 / 4 / 2 / 1.

**L4 往复 (reciprocation).** Goal: 让小锤每转一圈敲响一次铃铛。 Slot k0 = P layer 0. Fixed rod length 3.0 from k0's crank pin to the hammer slider (moves along +x, drawn in layer 1). Tray: short crank, medium crank, 12 teeth. Solution: medium crank in any orientation (hammer travels 2.0–4.0, one hit per turn). Short crank travels 2.5–3.5 and misses; the gear cannot hold the rod, hammer stays at 3.0. Expected 10 / 10 / 4 / 4 / 2 / 0.

**L5 小机器人 (chapter 1, phase).** Goal: 让小机器人迈开双腿，左右交替、步子稳稳地向前走。 World gains 陪伴. P (0,0) wind-up key + fixed 8; leg shaft L (3,0) with slots l0 (layer 0), l1 (layer 1, left leg), l2 (layer 2, right leg). Tray: 16, 8, medium crank ×2, short crank, long crank. Solution: l0 16, two medium cranks 180° apart (4 equivalent orientations). Same orientation hops, 90° staggers, medium + short/long limps, one crank hops on one leg, l0 = 8 does not mesh, a long crank on l0 sweeps into the power gear. Expected 2041 / 1629 / 4 / 159 / 1466 / 0.

**L6 机械花 · 修理 (chapter 3, cams and disassembly).** Goal: 这朵花开得太急了。让它慢慢绽放：开到最大时停一停再合上；摇柄转 2 圈，花开合 1 次。 World gains 美, and color floods outward from the flower over 2.8 s until the whole picture, sky included, goes from saturation 0.35 to full color (saved in progress). P (0,0) slot p0; cam shaft C (3,0) slots c0 (layer 0), c1 (layer 1). Follower straight above C in layer 1, rests on the base circle (d0 = 1.0), travel 0.9, carries the stem. Starts assembled (all removable): p0 = 12, c0 = 12, c1 = double cam, which opens 4 times in 2 turns. Tray: 8, 16, dwell, egg, small dwell. Solution 8 / 16 / dwell (once per 2 turns, 40% at the top). Fixing only the gears gives 2 openings; only the cam gives a pause but 2 openings; egg has the right count but 20% at the top (needs ≥ 30%); small dwell opens halfway; 16/8 + dwell opens 4 times; changing only p0 to 8 collides with the 12 on c0, so both gears must change together. Expected 4555 / 690 / 4 / 47 / 639 / 0.

**L7 日月仪 (chapter 6, bonus, compound gears and two outputs).** Goal: 摇柄转 4 圈，太阳转 1 圈；太阳每转 1 圈，月亮转 2 圈。 World gains 时间. Three layers: P (0,0) fixed 8 (layer 0); A (3,0) slots a0 (layer 0), a1 (layer 1); sun shaft S (3,3) slots s1 (layer 1), s2 (layer 2) + sun disc; moon shaft Mo (6,3) slot m2 (layer 2) + moon disc. Tray: 16 ×3, 8 ×2, 12 ×2. Solution a0 16, a1 8, s1 16, s2 16, m2 8: sun ×1/4 (same direction as the crank), moon ×1/2. 12/12 in the second stage gives sun ×1/2; reversing it gives sun ×1; 12/12 on the moon stage gives moon = sun; reversing it gives moon at half the sun's speed; a0 = 12 collides. Expected 796 / 293 / 1 / 106 / 186 / 0.

**L8 自己的花 (chapter 15, bonus, free creation).** Goal: 没有图纸。做一朵你自己的花。 World gains 自由. Same layout as L6 with nothing pre-assembled. Tray: 8, 12, 12, 16, all four cams. Success = the flower moves and nothing jams; 12 visibly different flowers (3 speeds × 4 cams). The flower's speed and cam are saved and shown on the level select screen. No goal demo. Expected 4555 / 690 / 48 / 3 / 639 / 0.

**Distractor rule.** L2–L7 must each have at least one legal configuration that uses a part from no solution, moves part of the machine, and misses the goal. The validator checks it (L1 and L8 are exempt).

### Awakening and progress

After a success the machine keeps turning and a gold orb hovers above the power source. Clicking it flies the orb along the drive chain into the output object, which plays a small "alive" motion (robot looks at the camera, flower sways, discs glow), then a card below the machine shows 世界有了：X (or 完成：{title} for tutorial levels) with time and number of test runs. From the click on the orb until the card is answered, the buttons and the key legend step aside. Progress (completed levels with time and runs, color restored, L8 flower) is saved in localStorage. All levels are selectable from the start; L7 and L8 are marked as bonus. The level select shows a picture of each output object, grey until its level is done, and outlines the next level to play.

### Telemetry and debug

Events go to localStorage and export as JSON (menu button or debug panel): levelStart, pick{part, from}, hoverSlot{slot, legal, reason}, place{part, slot, rot}, reject{part, slot, reason}, remove{part, slot}, runStart{configHash}, runResult{category, preds}, ghostView, awaken, levelComplete{time, runs, rejects, distinctConfigs, help}, plus levelReset and help. Each carries sessionId, testerId, timestamp and level id. URL parameters: `fb=0|1|2`, `specs=0`, `tester=<id>`, `level=L1..L8`, `debug=1`. The debug panel has input speed, feedback tier, showSpecs, collision circles, the transmission graph (lines between meshing shafts with ratios and ω), slot hit volumes, solve-in-one-click, level jump, the validator report (this level / all), "log a facilitator help", tester id, export and clear.

## Controls

| Input | Action |
|---|---|
| Left click a part (tray or machine) | Pick it up; picking a mounted part removes it. During a run, the machine stops and resets first |
| Move the mouse while holding | The part follows the cursor in a plane just in front of the machine; near a slot it shows a cyan or red preview at the real position, with conflicting parts tinted red |
| Left click while previewing | Legal: snaps on in 0.12 s with a click. Illegal: rejected, preview shakes, reason shown at the bottom |
| Left click empty space, right click, or Esc | Put the held part back in the tray |
| R | Turn the held part 90° counterclockwise |
| Tab | Cycle between candidate slots near the cursor (front and back layers) |
| Right drag / wheel | Orbit (±60° horizontal, 10°–80° pitch) / zoom. The view also leans a little toward the mouse, unless the system asks for reduced motion |
| 1 / 2 / 3 | Camera presets: front three-quarter, side (to see layers), top |
| Space or click the power source (anywhere on the crank or key) | Start / stop a test run (a held part goes back to the tray first). Hold Shift for 3× speed |
| 看目标 / 重置 / 选关 buttons | Goal demo / reset the level to its start / level select |

Slot hit test: each empty slot has an invisible cylinder (radius 0.6, one layer long) for ray picking; if the ray misses, the nearest slot within 48 px on screen is used. Mouse and keyboard only; touch is not supported. Controls are listed on the start menu and in a strip along the bottom of the screen. The interface scales with the window (designed at 1600 × 900, checked from 1024 × 768 to 1920 × 950).

## Win, lose, and progression

There is no losing and no timer. A level is won when a test run meets every goal condition and the player clicks the orb. Progress (which levels are done, with the latest time and runs, whether color is restored, the L8 flower) carries over between sessions in localStorage. Reset puts the level back to its start but keeps its attempt statistics.

## Look and sound

The look is **hand-painted gouache in real-time 3D**: a clockwork workbench high up among floating islands. Everything is meant to look brushed on, not rendered.

- **Materials.** Every surface goes through one painted shader: a five-step palette ramp (deep, shade, mid, light, spec), brush dabs, dark contours and bright worn edges. No photo textures and no physically based lighting. Parts are golden brass or blue-grey steel; the slab is cream-pink stone with lavender shadows, cracks and moss, in a riveted blue-steel frame with ivy; bench and tray are warm wood with brass corners.
- **Shapes.** Chunky and slightly toy-like: bevels wide enough to catch light, real tooth counts, lightening holes on large gears, cams from their profile formula, square holes on square shafts.
- **World color.** Until L6 is solved the world is an underpainting: 35% saturation, violet shadows, cream lights. State colors (cyan, red, gold) always stay vivid. After L6 it is in full color.
- **Light.** The power pulse is a gold bead with a tail; a jam leaves flickering red impact stars; the orb is an amber pearl with slow rays that lights the parts it passes; waking an object opens two rings of light and a burst of sparks. Bright spots bloom softly and the whole picture gets a faint paper tooth.
- **Backdrop.** Three painted layers (sky, far islands, near islands with a pale ruin) that shift against each other as the camera moves.
- **Interface.** Riveted slate-and-steel plates, brass for the main action, cream paper tags for the counters, LXGW WenKai (霞鹜文楷) as the handwriting-like typeface.

All models, materials and effects are made in code. The only asset files are the three backdrop images, painted by `tools/paint-assets.py`, and a subset of the font (SIL Open Font License, text in `assets/`). It is a full art pass for the prototype, made to test the painted style, not final game art.

Sound is synthesized with WebAudio after the first click: pick, place click, reject buzz, part rotate, a ratchet tick every 1/8 input turn, a chime per output turn, the bell, a jam grind, a success chord, the orb whoosh and the awakening sound.

## Prototype scope

Proves or disproves that a player with no mechanical background can fix these machines by observation and test runs alone, with slots that give no hints, and that waking the creature feels worth it.

**In the prototype**
- 8 levels (L1–L6 core, L7–L8 bonus) with exactly the plan's numbers, 11 parts, hand crank and wind-up key
- Placement legality, kinematics, driven parts and goal judging as a pure logic module (`js/logic.js`, no three.js) with Node unit tests and a validator that reproduces every level's expected counts
- Pick / preview / place / reject / remove / rotate, camera orbit and presets, Tab slot cycling
- Test runs with pulse, jam shaking and red flash, F0/F1/F2 feedback, live counters
- Goal demo, orb awakening, 世界有了 card, L6 color restore, L8 flower record
- A complete painted look for parts, creatures, bench, backdrop, effects and interface
- Level select with progress, reset, telemetry export, debug panel with validator report

**Deliberately left out**
- Cutscenes, dialogue, character animation (the spirit is only an orb)
- World diorama, planet growth, cycle system
- Final game art and audio files (the painted look here is made in code to test the style; sound is synthesized)
- Physics engine, torque, friction, dynamic jams
- P1/P2 parts and anything electrical
- Save system beyond localStorage, level editor (levels are JSON files)
- Touch, gamepad, mobile layout, other languages
- The plan's Vite/TypeScript build and single-file offline bundle: this repo forbids build steps, so the prototype is plain ES modules with three.js 0.187.0 from jsDelivr (needs a network connection)

### Files and testing

- `index.html`, `css/style.css`: page, HUD, menu, cards. `js/ui.js` fills them.
- Rules: `js/logic.js` (all rules, no three.js, Node-testable), `js/feedback-text.js`.
- Game: `js/game.js` (boot, level loading, input, placement, frame loop), `js/run.js` (test runs, pulse, goal demo, awakening, counters), `js/audio.js`, `js/telemetry.js`, `js/progress.js`, `js/debug.js`.
- Look: `js/paint.js` (painted shader, palettes, world color), `js/shapes.js` (beveled plates, turned and swept shapes), `js/meshes.js` (parts, shafts, collars, power sources), `js/displays.js` (output objects), `js/stage.js` (slab, bench, tray, props), `js/backdrop.js`, `js/fx.js` (glows, sparks, orb), `js/scene.js` (renderer, sun, camera), `js/post.js` (bloom and grading; lowers the internal resolution by itself when the GPU cannot keep up, and puts it back if that does not help), `js/thumbs.js` (level pictures, rendered once on load).
- `data/parts.json`, `data/levels/L1–L8.json`, `data/expected.json`: the plan's appendix data, unchanged.
- Unit tests: `node --test "tests/*.test.mjs"` (43 tests). Validator: `node tools/validate.mjs [L5]`, exit code 1 on any mismatch.
- Regenerating assets (Python, only needed after a change): `python tools/paint-assets.py` repaints the backdrop (needs numpy and Pillow). `python tools/subset-font.py <LXGWWenKai-Medium.ttf>` rebuilds the font subset and **must be run after changing any game text**, or new characters fall back to a system font; `--check` lists what is missing.
- The first version, with placeholder shapes, stays playable at `v1/`. Both versions share the same rules, level data and saved progress.

## Open questions

1. Can slots be left empty? Assumed yes (L3 needs it). If every slot must be filled, L3 needs a crossed belt or bevel gear (P1 parts) to teach reversal.
2. Awakening by clicking the orb (built) or played automatically after success?
3. Should "repair levels" (a wrong machine pre-assembled) become a regular level type? L6 is the only sample.
4. Story: if the player "is the little robot all along", who assembles the robot in chapter 1? One option: the previous cycle's robot built this one, revealed when chapter 14 rebuilds chapter 1.
5. Final part style: V2 tries painted brass and steel in a gouache world. Does it keep the parts as readable as V1's plain shapes did (compare H1 and H4 between the versions), and can the painted look be kept once creatures are modeled by hand?
6. Can chapters 12 and 13 use mechanical equivalents (program drum, punch cards) instead of circuits?
7. Pass lines for the hypotheses (for example median illegal attempts ≤ 3 on L1–L4, median rating ≥ 4) are first guesses, to be revised after the first two testers.

## Playtest notes

None yet. Planned test: 5–8 players with no mechanical background, 40–50 minutes each, thinking aloud and recorded. The facilitator gives one hint only after 3 minutes stuck and logs it with the debug panel's help button. Play L1–L6 in order, rate each level 1–5 ("was that worth it?") and answer "why is this right?", then L7–L8 if time allows, then a 5-minute interview. Half the players get `fb=0`, half `fb=1` (compare H3); `specs=0` alternates (compare H1 and H4). Any level where more than half the players are stuck over 5 minutes gets fixed before the next batch.

## Changelog

- 2026-12-23: Published as **V2** at the main URL: a new look for everything, rules and numbers unchanged. Hand-painted 3D materials, new models for all parts and output objects, a stone slab in a riveted frame, a wooden bench with props, a painted sky with floating islands, new light effects, a rebuilt interface with level pictures, a loading screen, and automatic quality scaling for slow GPUs. Gameplay-facing changes: every empty slot is now visible from the default camera (in V1 the three behind the sun and moon in L7 were not), the goal demo replaces the real output instead of overlapping it, the whole crank can be clicked to start a run, and the interface scales with the window. The first version is kept playable as **V1** at `v1/` with its own frozen design doc (`v1/DESIGN.md`); the version dropdown in the menu and on the hub switches between them.
- 2026-12-19: First prototype: 8 levels from the RelicLoom core-loop plan, pure logic module with unit tests and validator (all 8 levels match expected counts), 3D bench with assembly, test runs, F0–F2 feedback, goal demo, orb awakening, telemetry and debug panel.
