# Unknown Protocol II (V1, archived)

> This is the design of **V1**, kept so the first version stays playable and readable. It is frozen: the current version and its design doc are one folder up (`ideas/unknown-protocol-ii/DESIGN.md`). Both versions can be picked from the version dropdown on the hub and in the game's bottom strip.

**Status:** prototype
**Created:** 2026-12-06
**Play:** https://fyh828.github.io/protos/ideas/unknown-protocol-ii/v1/
**Pitch:** Build a conveyor-belt factory of color-blind robots from a shop, then watch it run for 22 seconds: robots grab cards in the colors their lenses let them see, fire matching sets for score, and the factory must hit a rising target each round.

## The idea

The player runs a small factory seen from above. Colored cards ride a conveyor belt from an entrance to a recycler at the far end, and robots stand in fixed slots beside the belt. Between rounds the player buys robots from a shop, places them in slots, merges duplicates to level them up, and fits them with colored lenses. Then the line starts, runs on its own for 22 seconds, and has to produce a target score. The player only watches during a run; every decision happens in the setup phase before it. This is the "number goes up" fantasy of an automation game, squeezed into short rounds with a score target to beat, like a roguelike deckbuilder's escalating blinds.

The core twist is that robots are color-blind. Each robot sees only the primary colors (red, yellow, blue) of the lenses it wears. A robot with only a red lens sees an orange card as red, cannot see a blue card at all, and sees wild cards like everyone else. Shooting robots collect two or three cards and fire them as a set: a set that shares a color makes a strong burst, and each color adds its own effect (red multiplies, yellow scales with how crowded the belt is, blue fires extra shots). A shooter waiting for a card it can use slowly loses patience; once impatient, it grabs whatever comes next and usually misfires. So the build is a balance of three things the start screen calls "adding water, adding flour, and refining": enough supply (printers), enough consumers (shooters and fusers), and enough color purity (lenses and painters) that the consumers stay patient.

Position on the belt matters because robots upstream see every card first and can starve the ones downstream. Belt expansions add a second and third belt folding back under the first. A slot between two belts works on both, so a robot there acts twice on the same card as it passes by in both directions. Rule-changing "protocols", bought in the shop or picked for free after each expansion, bend the rules: misfires that pay, belt loops that send cards around again, bonuses for robots with no lenses at all. These open up different builds, such as a pure single-color refinery, an amplify-and-fuse line, or a deliberately impatient no-lens factory.

Compared with an auto-battler there is no opponent: the threat is the score target and the line's own traffic jams, starvation and misfires. Compared with a factory game the layout is fixed and tiny, and the interest is in tuning a few robots' colors and order rather than in routing. The prototype covers a full run of nine rounds and an endless mode. Beyond that the idea has room for more robot types and protocols, moving or rebuilding belts, and longer campaigns; none of that is designed yet.

## Core loop

1. **Setup** (untimed): read the shop, buy robots and lenses, place or merge robots, maybe buy a protocol, maybe refresh the shop.
2. **Run** (22 seconds of simulated time; 7–22 s real time at 1x–3x speed): the line works on its own. Watch which robots starve, jam or misfire.
3. **Result:** reach the target and earn gold for the next setup, or fall short and lose the run.
4. Every third round the belt expands and you pick a free protocol.

One round takes roughly 1 minute. A full run (9 rounds) takes about 10–20 minutes.

## Rules and systems

### Run structure

- A run has 3 acts (大关) of 3 rounds (小关) each. Score targets:

  | Act | Round 1 | Round 2 | Round 3 |
  |-----|---------|---------|---------|
  | 1   | 350     | 900     | 2,200   |
  | 2   | 5,500   | 14,000  | 36,000  |
  | 3   | 95,000  | 260,000 | 750,000 |

- Each round is a setup phase followed by a run phase. Score starts at 0 each round.
- A run starts by picking one of three blueprints (see Blueprints). Gold, robots, the bench and protocols carry over between rounds. Score and the overdrive gauge do not.

### The factory floor

The floor is 960 × 580 units, y pointing down. Belts are horizontal or vertical paths. Distances along the belt are measured from the entrance.

- **Act 1:** one straight belt from (860, 140) leftward to (120, 140). Length 740.
- **Act 2:** the belt turns down at the left end and runs back right: (120, 140) → (120, 300) → (860, 300). Length 1,640. The shape is an S.
- **Act 3:** it turns down again at the right end and runs left: (860, 300) → (860, 460) → (120, 460). Length 2,540.
- **Main entrance** at the start (distance 10). In act 3 a **second entrance** is added just after the left turn on the middle belt (distance 912).
- **Recycler** at the end of the belt.
- Belt speed: 128 units per second.
- Cards need 34 units between them. A new card is placed at the requested point, or 8 units after, 8 before, or 16 after, wherever there is room (32 units clear). If none of those is free, the card is not created.

### Slots

There are 20 slots, numbered #1–#20 on screen. New slots open with each act; robots already placed stay where they are.

| Slots | Position | Opens in | Beside |
|-------|----------|----------|--------|
| #1–#4 | y 64, x 760 / 580 / 400 / 220 | Act 1 | above belt 1 |
| #5–#8 | y 216, x 760 / 580 / 400 / 220 | Act 1 | below belt 1; from act 2 also above belt 2 (**dual**) |
| #9–#12 | y 376, x 220 / 400 / 580 / 760 | Act 2 | below belt 2; from act 3 also above belt 3 (**dual**) |
| #13–#14 | x 54, y 180 / 266 | Act 2 | the left turn between belts 1 and 2 |
| #15–#18 | y 526, x 760 / 580 / 400 / 220 | Act 3 | below belt 3 |
| #19–#20 | x 912, y 342 / 424 | Act 3 | the right turn between belts 2 and 3 |

**What a slot reaches.** Each robot type has a reach (below). A robot watches every straight belt piece close enough to it:

- a horizontal belt within 96 units vertically: the stretch from x − reach to x + reach (clipped to the belt), if longer than 16 units;
- a vertical belt within 86 units horizontally: the stretch from y − 0.78 × reach to y + 0.78 × reach, if longer than 14 units.

The point on each stretch level with the slot is its **work point**. Robots take, buff or paint cards at their work points. A **dual slot** is one that reaches two horizontal belts (counted with reach 66). Robots there work on both belts, so they meet each card twice. Robots with a long reach at the corner slots can also catch a short end of the neighbouring straight belt.

### Cards

| Card | Colors it contains | Base power |
|------|--------------------|------------|
| Red / Yellow / Blue | itself | 10 |
| Orange | red + yellow | 18 |
| Green | yellow + blue | 18 |
| Purple | red + blue | 18 |
| Wild (◆) | counts as any color | 12 |

- A new card's power = base power × overdrive multiplier × any bonus from the robot that made it. Cards made by fusing, looping or Wild Split carry their own power and skip the overdrive multiplier.
- **Entrances** add a random red, yellow or blue card every 1.2 seconds (the first one 0.6 s into the round). If the spot is blocked, they try again 0.3 s later.
- **Recycler:** every card that reaches the end is recycled. It gives 10 overdrive energy (14 for orange/green/purple), and every second recycled card in a round gives $1.

### Lenses and what robots see

- A robot has 0–3 lenses, at most one of each primary color. Lenses show as dots under the robot.
- A robot sees the part of a card's colors that its lenses cover. With a red lens, an orange card looks red and a blue card is invisible. With red and yellow lenses, an orange card looks orange. Every robot sees wild cards, including robots with no lenses.
- Shop robots come with random lenses: 14% none, 58% one, 28% two different colors.

### Robots

Numbers given as Lv1 / Lv2 / Lv3.

| Robot | Cost | Role | Reach | Chambers | Patience |
|-------|------|------|-------|----------|----------|
| 🖨 Printer (产牌工) | $8 | adds cards | 66 | – | – |
| 🔫 Gunner (快枪手) | $10 | fast shooter | 66 | 2 | 0.75 s |
| 💥 Heavy cannon (重型爆发炮) | $16 | big shooter | 92 | 3 | 2.6 s |
| ⚡ Relay amplifier (中继增幅机) | $12 | multiplies passing cards | 72 | – | – |
| ⚗ Fuser (融合加工机) | $15 | merges cards into a wild | 72 | 2 | 1.8 s |
| 🎨 Painter (染色分拣机) | $12 | recolors passing cards | 70 | – | – |
| 💰 Mint (回收印钞机) | $14 | eats cards for gold and energy | 68 | – | – |

**Printer.** Every 1.15 / 0.78 / 0.52 s it adds a card at its work point (on a dual slot it alternates belts), with power × 1.0 / 1.45 / 2.15. If there is no room it is jammed (堵) and retries every 0.12 s. The card's color depends on its lenses:

- 0 lenses: 35% wild (power × 1.5), otherwise a random primary.
- 1 lens: 75% that color, otherwise one of the other two primaries.
- 2 lenses: 40% their mix (for example red + yellow → orange), 30% each single color.
- 3 lenses: 50% a random orange/green/purple, 50% a random primary.

**Shooters and the fuser** (gunner, cannon, fuser) fill their chambers one card at a time and act when all are full:

1. After taking a card, the robot reloads for 0.45 / 0.34 / 0.25 s (gunner), 0.65 / 0.50 / 0.38 s (cannon) or 0.55 / 0.42 / 0.32 s (fuser), and cannot take another card meanwhile. When the reload that follows the last chamber ends, it fires.
2. When not reloading, it takes the nearest card within 26 units of a work point that it can see and that **fits**. A card fits when the chambers are empty, when it is wild, or when it shares a seen color with every non-wild card already loaded.
3. While any card is on its stretch and it takes nothing, its patience drains. At zero it becomes impatient (急了!) and takes the next card within 26 units of a work point, whether it fits or not, even one it cannot see. Taking any card refills patience.
4. Because fitting cards always share a color, misfires only happen through impatience.

**Firing** looks at the cards' true colors:

- All wild: **wild sweep** (万能齐射).
- Otherwise, take the colors every non-wild card shares. None: **misfire** (杂色). One primary: a burst of that color. Two primaries: a burst of their mix.
- Two chambers make a **burst**. Three chambers (cannon) make a **super burst**.

**Gunner and cannon score.** Start from the average power of the fired cards × the level multiplier (gunner 1.0 / 2.0 / 3.8, cannon 1.0 / 2.1 / 4.2). Then:

- Misfire: × 0.45.
- Wild sweep: × 3.2 (gunner) or × 4.2 (cannon).
- Burst: × 2.2; super burst: × 4.8. Then color effects, and a mix gets the effects of both its colors:
  - **Red (穿核):** × 1.5 (super × 1.8).
  - **Yellow (共振):** × (1 + 0.12 × cards on the belt right now) (super: 0.18 per card).
  - **Blue (克隆):** fires 2 shots (super: 3), multiplying the score by that count.

**Fuser.** When full it outputs one wild card 14 units after its last work point, with power = (sum of the two cards' power) × 2.0 / 2.8 / 4.0, and scores 45% of that power immediately. A misfire outputs a wild card of power 8 instead. If there is no room on the belt, the fused card is lost.

**Relay amplifier.** It never takes cards. Each card passing within 18 units of a work point is multiplied once per work point: × 1.6 / 2.3 / 3.3 if the relay can see it, × 1.25 / 1.5 / 1.85 if not. On a dual slot a card passes two work points, so it is multiplied twice.

**Painter.** It never takes cards. When ready, it recolors the first non-wild card within 22 units of a work point that is not already its color, and multiplies its power by 1.25 / 1.45 / 1.75. Its color is its lens (1 lens), the mix of its two lenses (2), a random orange/green/purple each time (3), or wild (0 lenses). Cooldown after a recolor: 0.55 / 0.38 / 0.24 s, × 1.55 when painting wild.

**Mint.** When ready, it eats the first card within 24 units of a work point that it can see (with no lenses, any card). It gives $1 / $2 / $3 plus $1 if the card's power is 100+, $2 if 1,000+, $3 if 10,000+, and 14 / 22 / 34 overdrive energy. Cooldown 0.65 / 0.48 / 0.34 s.

### Overdrive gauge (动力槽)

- Energy comes from recycled cards and mints. Starting at level 0, it takes 50 energy to reach level 1; after reaching level L, the next level needs round(50 × 1.45^L).
- Each level multiplies the power of every card created afterwards by 1.35 (so level L gives × 1.35^L).
- The gauge resets to level 0 at the start of every round.

### Setup phase: shop, bench, merging, selling

- **Shop**, rebuilt at the start of every setup phase:
  - 4 robot offers. The first is a printer (45%) or one of printer, relay, painter, mint, fuser. The other three are drawn from printer, gunner ×2, cannon, relay, painter, mint, fuser in act 1, and from printer, gunner, cannon ×2, relay, fuser, painter, mint from act 2 on. Price = robot cost.
  - 2 lens offers in two different colors, $6 each.
  - 2 protocol offers the player does not own yet, at their listed price.
  - Refresh: $3, then $2 more each time in the same setup phase.
- **Placing:** a bought robot goes into an empty slot or an empty bench space. Placed and benched robots can be moved anywhere; dropping one on another robot swaps them.
- **Bench:** 6 spaces. Benched robots do nothing during a run.
- **Merging:** dropping a robot (from the shop, a slot or the bench) on a robot of the same type below Lv3 merges them. New level = the two levels added, capped at 3. The lenses are combined (at most one of each color).
- **Lenses:** a lens goes on any placed or benched robot that does not already have that color.
- **Selling:** a robot sells for 60% of the shop price of it and of every robot merged into it (at least $1). Lenses are not refunded. Starting robots count at their shop price.

### Round end and rewards

- The round ends when the 22 seconds run out, or earlier if the player presses Settle (提前结算), which is allowed once the target is reached.
- **Target reached:** gain $10 + 3 × act + 2 × round, plus $1 for every full 50% over the target (at most $6). Then the next round's setup begins.
- **Target missed:** the run is over.
- After round 3 of acts 1 and 2 the belt expands to the next act and the player picks 1 of 3 random unowned protocols for free.
- After round 3 of act 3 the run is won. The player can start a new run or continue in **endless mode**: each further round's target is the previous one × 2.6, and the act stays at 3.

### Protocols (核心协议)

Ten protocols, each owned at most once. They stay for the rest of the run.

| Protocol | Cost | Effect |
|----------|------|--------|
| Loopback 末端回流 | $22 | A card reaching the recycler has a 45% chance to go back to the start with power × 1.8 instead, if there is room there (at most 5 loops per card). |
| Impatient Blast 急躁爆破 | $18 | Misfires score × 1.8 instead of × 0.45 and give +$2. A fuser misfire gives +$2 and outputs a wild of (sum of powers) × 1.25. |
| Dual Resonance 双轨共振 | $20 | Robots on dual slots: power × 1.75 and speed × 1.35. A relay there adds 35% to the bonus part of its boost (× 1.6 becomes × 1.81), and a mint there gives × 1.35 energy. |
| Overload 过载拥堵 | $19 | While 14+ cards are on the belt, gunner and cannon scores × 1.75. |
| Prism Mastery 棱镜精通 | $21 | New orange/green/purple cards × 2.4 power; mixed-color bursts × 2.4; painters painting a mix give an extra × 1.35; fusing a mixed set gives × 1.6. |
| Pure White 纯白协议 | $20 | Robots with no lenses: power × 2.8 and speed × 2.8. |
| Wild Split 万能裂变 | $20 | Every wild sweep also puts a wild card (power = the average of the fired cards) back on the belt. |
| Mint Frenzy 回收狂潮 | $18 | Overdrive energy × 2, and +$4 for every overdrive level gained. |
| Streak Engine 热机连发 | $19 | Each robot's consecutive bursts and sweeps add +15% each, with no cap (× (1 + 0.15 × streak)). A misfire resets the streak. |
| Express Belt 高速传动 | $17 | Belt speed × 1.35; entrances add a card every 0.8 s instead of 1.2 s. |

"Power" here multiplies printed card power, gunner/cannon score and fuser output. "Speed" multiplies how fast printer, painter and mint cooldowns and shooter reloads run down.

### Blueprints (starting setups)

| Blueprint | Gold | Robots (all Lv1) |
|-----------|------|------------------|
| Standard Workshop 标准工坊 | $22 | Printer (red, yellow) at #1, gunner (red, yellow) at #3 |
| Mono-Red Refinery 纯色精炼厂 | $16 | Printer (red) at #1, painter (red) at #2, cannon (red) at #4 |
| Amp & Fusion Line 增幅加工线 | $18 | Printer (red, yellow) at #1, relay (red, yellow) at #2, fuser (red, yellow) at #6, gunner (red, yellow) at #8 |

### On-screen information

- **Top bar:** act and round, score bar against the target, time left, gold, overdrive level and multiplier, and the buttons.
- **Canvas:** belts with moving chevrons, cards showing their power, each robot's stretch shaded in its lens color, chamber dots above shooters and a patience bar below them. While dragging, the target slot previews the stretch it would reach and labels the drop (place, merge, swap, lens).
- **Sidebar, setup:** shop, protocol shop, bench, owned protocols, sell zone.
- **Sidebar, run:** a live list of robots ranked by score, with warnings: jammed (堵车), impatient misfires (急躁×n), starving (饥饿 n%, idle time).
- **Bottom strip:** cards produced, consumed and recycled per second over the last 3 s, belt fill, and one line of advice.
- **Tooltips:** hovering a robot shows its stats at its level, its lenses and its description.

## Controls

Supported in the prototype (desktop, mouse and keyboard):

- **Drag** a shop robot onto a slot or bench space to buy it; onto a same-type robot to merge.
- **Drag** a lens onto a robot to fit it.
- **Drag** a placed or benched robot to another slot or bench space to move or swap it, onto a same-type robot to merge, or onto the sell zone to sell it.
- **Click instead of drag:** click a card or robot to select it, then click the target. Click it again, right-click the canvas or press **Esc** to cancel.
- **Hover** a robot for its stats.
- **Space** or the main button: start the run (setup), or settle early once the target is reached.
- **Top-right buttons:** speed 1x / 2x / 3x (cycles), mute, 重开 (abandon the run and pick a new blueprint; there is no confirmation).
- **Version dropdown** in the bottom strip: switch to another version of the prototype; **What's new** next to it lists each version's changes.
- The start screen (blueprint choice) lists these controls.

Touch is not supported (untested).

## Win, lose, and progression

- **Win a run:** clear all 9 rounds. Endless mode can follow.
- **Lose:** miss a round's target. The run ends and a new one starts from the blueprint choice.
- **Within a run:** gold, robots, levels, lenses, bench and protocols carry over. The belt grows with each act.
- **Between runs:** nothing carries over. Progress is not saved; reloading starts over.

## Look and sound

- **Visual style:** a dark industrial control-room dashboard. Near-black blue-grey panels, a faint engineering grid on the canvas, amber and cyan accents, monospace numbers. Belts are dark tracks with flowing chevrons showing direction. Cards are small tiles with a color strip (two strips for mixed colors) and their power. Robots are rounded boxes with an emoji icon, level stars, lens dots, chamber dots and a patience bar. Firing draws a beam from the robot to a "score core" at the top of the canvas, with rings and floating score text.
- **Sound:** short synthesized Web Audio blips: clicks, drops, merges, coins, a pitch per burst color, a rising chord when the target is met, a fanfare on expansion, a falling line on defeat. Sound starts only after the first click.
- **Placeholders:** everything. Emoji icons, code-drawn shapes, synthesized sounds. No asset files.
- **Language:** the UI is Chinese only.

## Prototype scope

Written when the prototype was imported into this repo; these questions are inferred from the build and should be confirmed by the designer. Does building a short conveyor line of color-limited, impatient robots, then watching it run, make a satisfying build-and-watch loop? Do lenses, patience and belt order create real placement decisions, and do the protocols open distinct builds?

**In the prototype**

- Full run: 3 acts × 3 rounds with targets, belt expansions, victory, endless mode, defeat.
- 7 robot types with 3 levels, merging, lenses, 6-space bench, selling.
- 10 protocols (shop and free pick on expansion), 3 starting blueprints.
- Shop with refresh, gold economy, overdrive gauge, loopback recycler.
- Live diagnostics (sidebar ranking, telemetry strip, advice line), tooltips, drag previews, 1x–3x speed, synthesized sound with mute.

**Deliberately left out**

- Saving, settings, meta-progression between runs.
- Building or reshaping belts yourself; the layout is fixed per act.
- Art, music, English text, touch controls.

## Open questions

- **Relation to the first Unknown Protocol:** the name says this is a second version. What did the first one try, and what changed?
- **Merging:** two robots of any level merge into the sum of their levels (capped at 3), so Lv2 + Lv2 wastes a level. Keep that, or switch to three-of-a-kind, or two equal levels only?
- **Overdrive reset:** the gauge resets every round. Should part of it carry over to reward economy builds?
- **Target curve:** targets grow about 2.5× per round. Is act 3 (up to 750,000) reachable with real builds? Untested.
- **Text vs. rules:** a few in-game descriptions differ from the actual rules. Overload says "all output robots" but only gunners and cannons get it. The painter text quotes only its Lv1 bonus. Fix the text or the rules?
- **Lost fused cards:** a fuser's output vanishes if the belt has no room. Should it wait instead?
- **Early settle:** settling early gives up any further gold from mints and the recycler in that round. Is that the intended trade-off?
- **Language:** Chinese only. Add English for a wider playtest?

## Playtest notes

None yet.

## Changelog

- 2026-12-07: Archived as V1 at `v1/` when V2 took over the main URL. Added the version dropdown to the bottom strip and fixed the hub and design-doc links for the new folder. Rules unchanged.
- 2026-12-06: Fixed canvas text. Canvas font settings used CSS variables, which canvas ignores, so labels drew at the wrong size (robot names overlapped their icons); they now use the real font stacks. Also fixed the printer and fuser icons, which were drawn dark on dark and invisible.
- 2026-12-06: Imported the existing single-file prototype into the repo. Added links to the hub and to this doc, a controls line on the start screen, a tab icon, and the tab title "Unknown Protocol II". Design doc written from the prototype's code.
