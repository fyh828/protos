# Unknown Protocol II

**Status:** prototype
**Created:** 2026-12-06
**Play:** https://fyh828.github.io/protos/ideas/unknown-protocol-ii/
**Pitch:** Build a conveyor-belt factory of color-blind robots from a shop, then watch it run for 22 seconds: robots grab cards in the colors their lenses let them see, fire matching sets for score, and the factory must hit a rising target each round. Lenses are scarce, and how you collect them decides the run's color build: mono, multi, composite or colorless.

## The idea

The player runs a small factory seen from above. Colored cards ride a conveyor belt from an entrance to a recycler at the far end, and robots stand in fixed slots beside the belt. Between rounds the player buys robots from a shop, places them in slots, merges duplicates to level them up, and fits them with colored lenses. Then the line starts, runs on its own for 22 seconds, and has to produce a target score. The player only watches during a run; every decision happens in the setup phase before it. This is the "number goes up" fantasy of an automation game, squeezed into short rounds with a score target to beat, like a roguelike deckbuilder's escalating blinds.

The core twist is that robots are color-blind. Each robot sees only the primary colors (red, yellow, blue) of the lenses it wears. A robot with only a red lens sees an orange card as red, cannot see a blue card at all, and sees wild cards like everyone else. Shooting robots collect two or three cards and fire them as a set: a set that shares a color makes a strong burst, and each color adds its own effect (red multiplies, yellow scales with how crowded the belt is, blue fires extra shots). A shooter waiting for a card it can use slowly loses patience; once impatient, it grabs whatever comes next and usually misfires. So the build is a balance of three things the start screen calls "adding water, adding flour, and refining": enough supply (printers), enough consumers (shooters and fusers), and enough color purity (lenses and painters) that the consumers stay patient.

Position on the belt matters because robots upstream see every card first and can starve the ones downstream. Belt expansions add a second, third and fourth belt folding back under the first, and in the last act the end of the belt loops back to the start. A slot between two belts works on both, so a robot there acts twice on the same card as it passes by in both directions. Rule-changing "protocols", bought in the shop or picked for free after each expansion, bend the rules: misfires that pay, belt loops that send cards around again, bonuses for robots with no lenses at all. These open up different builds, such as a pure single-color refinery, a three-color split line, a composite prism line, or a lensless factory that grabs anything and lives on wild cards.

Compared with an auto-battler there is no opponent: the threat is the score target and the line's own traffic jams, starvation and misfires. Compared with a factory game the layout is fixed and tiny, and the interest is in tuning a few robots' colors and order rather than in routing. The prototype covers a full run of fifteen rounds (five acts) with three lives, and an endless mode. Beyond that the idea has room for more robot types and protocols, moving or rebuilding belts, and longer campaigns; none of that is designed yet.

Each run aims to complete one **color build**, following the original Unknown Protocol's color-module design. Shop robots come without lenses, so lenses (the color modules) have to be collected one at a time, and how you collect them sets the build:

| Build | Lenses collected | Payoff protocol |
|-------|------------------|-----------------|
| Mono (单色) | A few, all one color: the whole line sees only that color | 单色专精 Mono Focus |
| Multi (异色) | Different colors spread across robots, so every color gets taken evenly | 三色轮转 Tri Rotation |
| Composite (复合) | Many: two-lens robots print, paint and see orange/green/purple | 棱镜精通 Prism Mastery |
| Colorless (无色) | None: lensless robots fire Normal shots and feed on wild cards | 纯白协议 Pure White, 万能裂变 Wild Split |

## Core loop

1. **Setup** (untimed): read the shop, buy robots and lenses, place or merge robots, maybe buy a protocol, maybe refresh the shop.
2. **Run** (22 seconds of simulated time; 7–22 s real time at 1x–3x speed): the line works on its own. Watch which robots starve, jam or misfire.
3. **Result:** reach the target and earn gold for the next setup, or fall short, lose one of three lives (♥) and replay the round.
4. Every third round the belt changes shape and you pick a free protocol.

One round takes roughly 1 minute. A full run (15 rounds) takes about 20–30 minutes.

## Rules and systems

### Run structure

- A run has 5 acts (大关) of 3 rounds (小关) each. Score targets:

  | Act | Round 1 | Round 2 | Round 3 |
  |-----|---------|---------|---------|
  | 1   | 350     | 900     | 2,000   |
  | 2   | 4,500   | 8,500   | 15,000  |
  | 3   | 32,000  | 70,000  | 150,000 |
  | 4   | 350,000 | 800,000 | 2,000,000 |
  | 5   | 5,000,000 | 10,000,000 | 22,000,000 |

  The targets were fitted to a headless bot (see Playtest notes): each sits between the bot's 25th and 50th percentile score for that round, across the four color builds.
- **Lives:** a run has 3 lives, shown as three hearts in the top bar. Missing a target costs one heart; the round is then replayed (see Round end). The run is lost when the last heart breaks. Lives do not regenerate.
- Each round is a setup phase followed by a run phase. Score starts at 0 each round.
- A run starts by picking one of four blueprints (see Blueprints). Gold, robots, the bench, the lens stash, protocols and lives carry over between rounds. Score and the overdrive gauge do not.

### The factory floor

The floor is 960 × 580 units in acts 1–3 and 960 × 720 from act 4, y pointing down. The canvas rescales to fit when it grows. Belts are horizontal or vertical paths. Distances along the belt are measured from the entrance. The belt changes in every act:

- **Act 1 — straight line:** one belt from (860, 140) leftward to (120, 140). Length 740.
- **Act 2 — S fold:** the belt turns down at the left end and runs back right: (120, 140) → (120, 300) → (860, 300). Length 1,640. The middle row of slots becomes dual.
- **Act 3 — three-tier snake:** it turns down again at the right end and runs left: (860, 300) → (860, 460) → (120, 460). Length 2,540. A second entrance opens.
- **Act 4 — four-tier snake:** it turns down at the left end once more and runs right: (120, 460) → (120, 600) → (860, 600). Length 3,420. A third entrance opens, and the slot row between tiers 3 and 4 becomes dual. A card from the main entrance can no longer reach the end within a round, so the lower tiers rely on their own entrances and printers.
- **Act 5 — ring bus (回环总线):** same belt as act 4, but its end is joined to the start by a return pipe along the right edge. The first time a card reaches the end, the recycler station gives its overdrive energy (no gold), and the card travels the pipe for 1.6 s and re-enters at the main entrance with power × 1.25. The second time it arrives it is recycled normally. Robots cannot touch cards inside the pipe. If the entrance stays blocked for 1 s after the trip, the card is recycled at once (gold, no second energy). At most 14 cards ride the pipe at a time; beyond that, arriving cards are recycled.
- **Entrances:** main entrance at the start (distance 10); from act 3 a **second entrance** just after the left turn onto tier 2 (distance 912); from act 4 a **third entrance** just after the left turn onto tier 4 (distance 2,692).
- **Recycler** at the end of the belt (the recycler station in act 5).
- Belt speed: 128 units per second.
- Cards need 34 units between them. A new card is placed at the requested point, or 8 units after, 8 before, or 16 after, wherever there is room (32 units clear). If none of those is free, the card is not created.

### Slots

There are 26 slots, numbered #1–#26 on screen. New slots open with acts 2, 3 and 4; robots already placed stay where they are.

| Slots | Position | Opens in | Beside |
|-------|----------|----------|--------|
| #1–#4 | y 64, x 760 / 580 / 400 / 220 | Act 1 | above belt 1 |
| #5–#8 | y 216, x 760 / 580 / 400 / 220 | Act 1 | below belt 1; from act 2 also above belt 2 (**dual**) |
| #9–#12 | y 376, x 220 / 400 / 580 / 760 | Act 2 | below belt 2; from act 3 also above belt 3 (**dual**) |
| #13–#14 | x 54, y 180 / 266 | Act 2 | the left turn between belts 1 and 2 |
| #15–#18 | y 526, x 760 / 580 / 400 / 220 | Act 3 | below belt 3; from act 4 also above belt 4 (**dual**) |
| #19–#20 | x 912, y 342 / 424 | Act 3 | the right turn between belts 2 and 3 |
| #21–#24 | y 666, x 220 / 400 / 580 / 760 | Act 4 | below belt 4 |
| #25–#26 | x 54, y 494 / 570 | Act 4 | the left turn between belts 3 and 4 |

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
- **Fused cards:** a wild card made by a fuser or by Wild Split is marked fused (a purple dot in its corner). Shooters take it like any wild, but fusers ignore it: a card can be fused at most once. It also inherits its source cards' relay record (see Relay amplifier).
- **Entrances** add a random red, yellow or blue card every 1.2 seconds (the first one 0.6 s into the round). If the spot is blocked, they try again 0.3 s later.
- **Recycler:** every card that reaches the end is recycled. It gives 10 overdrive energy (14 for orange/green/purple), and every second recycled card in a round gives $1.

### Lenses and what robots see

- Lenses are the game's **color modules**. A robot has 0–3 lenses, at most one of each primary color. Lenses show as dots under the robot.
- A robot sees the part of a card's colors that its lenses cover. With a red lens, an orange card looks red and a blue card is invisible. With red and yellow lenses, an orange card looks orange. Every robot sees wild cards, including robots with no lenses.
- **Lenses are scarce.** Shop robots always come with no lenses. Lenses come only from the lens shelf (2 per shop, in two different colors, $6 each), the Standard Workshop's two gift lenses, and the starting robots of the other blueprints. Merging two robots still combines their lenses.
- **Lens stash (镜片库存):** a shop lens can be dropped on a robot to fit it, or on the stash to buy it and fit it later. Stash lenses are fitted for free by dropping them on a robot. Lenses cannot be removed once fitted, and are not refunded when a robot is sold.
- The setup sidebar counts fitted red/yellow/blue lenses and names the current build: colorless (no lenses), composite (2+ robots with two or more lenses), mono (one color only) or multi (otherwise). The label is advice, except that it also drives the expansion pick's guaranteed protocol (see Round end).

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

- 0 lenses: 35% wild (power × 1.5; 60% with Pure White), otherwise a random primary.
- 1 lens: 80% that color, otherwise one of the other two primaries.
- 2 lenses: 40% their mix (for example red + yellow → orange), 30% each single color.
- 3 lenses: 50% a random orange/green/purple, 50% a random primary.

**Shooters and the fuser** (gunner, cannon, fuser) fill their chambers one card at a time and act when all are full:

1. After taking a card, the robot reloads for 0.45 / 0.34 / 0.25 s (gunner), 0.65 / 0.50 / 0.38 s (cannon) or 0.55 / 0.42 / 0.32 s (fuser), and cannot take another card meanwhile. When the reload that follows the last chamber ends, it fires.
2. When not reloading, it takes the nearest card within 26 units of a work point that it can see and that **fits**. A card fits when the chambers are empty, when it is wild, or when it shares a seen color with every non-wild card already loaded.
3. While any card is on its stretch and it takes nothing, its patience drains. At zero it becomes impatient (急了!) and takes the next card within 26 units of a work point, whether it fits or not, even one it cannot see. Taking any card refills patience.
4. Because fitting cards always share a color, misfires only happen through impatience.
5. **Normal mode (常规模式):** a shooter or fuser with no lenses cannot tell colors apart, so it does not wait. It takes a wild card in its grab window if there is one, otherwise the nearest card, as soon as it is not reloading. It has no patience timer and never misfires: if the cards it grabbed happen to share a color it bursts as usual, and if not it makes a Normal shot or normal fusion. A fuser in normal mode skips fused cards like any fuser.

**Firing** looks at the cards' true colors:

- All wild: **wild sweep** (万能齐射).
- Otherwise, take the colors every non-wild card shares. None: **misfire** (杂色), or a **Normal shot** (常规射击) for a robot with no lenses. One primary: a burst of that color. Two primaries: a burst of their mix. Lensless robots burst the same way as any other robot when the cards match. Normal shots get no color effects.
- Two chambers make a **burst**. Three chambers (cannon) make a **super burst**.

**Gunner and cannon score.** Start from the average power of the fired cards × the level multiplier (gunner 1.0 / 2.0 / 3.8, cannon 1.0 / 2.1 / 4.2). Then:

- Normal shot: × 1.0 (gunner) or × 1.5 (cannon); × 2.0 more with Pure White. It resets the Streak Engine streak.
- Misfire: × 0.45.
- Wild sweep: × 3.2 (gunner) or × 4.2 (cannon); × 2.0 more for a lensless robot with Pure White.
- Burst: × 2.2; super burst: × 4.8. Then color effects, and a mix gets the effects of both its colors:
  - **Red (穿核):** × 1.5 (super × 1.8).
  - **Yellow (共振):** × (1 + 0.12 × cards on the belt right now) (super: 0.18 per card).
  - **Blue (克隆):** fires 2 shots (super: 3), multiplying the score by that count.

**Fuser.** When full it outputs one fused wild card 14 units after its last work point, with power = (sum of the two cards' power) × 2.0 / 2.8 / 4.0, and scores 45% of that power immediately. A misfire outputs a wild card of power 8 instead. When a lensless fuser's two cards share no color, it makes a **normal fusion** (常规融合) at half that rate, × 2.0 more with Pure White; a matching pair fuses at the full rate without the Pure White bonus. If there is no room on the belt, the fused card is lost.

**Relay amplifier.** It never takes cards. Each card passing within 18 units of a work point is multiplied once per work point: × 1.6 / 2.3 / 3.3 if the relay can see it, × 1.25 / 1.5 / 1.85 if not. On a dual slot a card passes two work points, so it is multiplied twice. The card remembers which work points have boosted it, and the record survives a trip through Loopback or the act-5 ring and passes to any fused or split wild card made from it, so no relay can boost the same power twice.

**Painter.** It never takes cards. When ready, it recolors the first non-wild card within 22 units of a work point that is not already its color, and multiplies its power by 1.25 / 1.45 / 1.75. Its color is its lens (1 lens), the mix of its two lenses (2), a random orange/green/purple each time (3), or wild (0 lenses). Cooldown after a recolor: 0.55 / 0.38 / 0.24 s, × 1.55 when painting wild.

**Mint.** When ready, it eats the first card within 24 units of a work point that it can see (with no lenses, any card). It gives $1 / $2 / $3 plus $1 if the card's power is 100+, $2 if 1,000+, $3 if 10,000+, and 14 / 22 / 34 overdrive energy. Cooldown 0.65 / 0.48 / 0.34 s.

### Overdrive gauge (动力槽)

- Energy comes from recycled cards and mints. Starting at level 0, it takes 50 energy to reach level 1; after reaching level L, the next level needs round(50 × 1.45^L).
- Each level multiplies the power of every card created afterwards by 1.35 (so level L gives × 1.35^L).
- The gauge resets to level 0 at the start of every round.

### Setup phase: shop, bench, merging, selling

- **Shop**, rebuilt at the start of every setup phase:
  - 4 robot offers, all without lenses. The first is a printer (45%) or one of printer, relay, painter, mint, fuser. The other three are drawn from printer, gunner ×2, cannon, relay, painter, mint, fuser in act 1, and from printer, gunner, cannon ×2, relay, fuser, painter, mint from act 2 on. Price = robot cost.
  - 2 lens offers in two different colors, $6 each.
  - 2 protocol offers the player does not own yet, at their listed price.
  - Refresh: $3, then $2 more each time in the same setup phase.
- **Placing:** a bought robot goes into an empty slot or an empty bench space. Placed and benched robots can be moved anywhere; dropping one on another robot swaps them.
- **Bench:** 6 spaces. Benched robots do nothing during a run.
- **Merging:** dropping a robot (from the shop, a slot or the bench) on a robot of the same type below Lv3 merges them. New level = the two levels added, capped at 3. The lenses are combined (at most one of each color).
- **Lenses:** a lens goes on any placed or benched robot that does not already have that color, or into the lens stash (no limit) to be fitted later for free.
- **Selling:** a robot sells for 60% of the shop price of it and of every robot merged into it (at least $1). Lenses are not refunded. Starting robots count at their shop price.

### Round end and rewards

- The round ends when the 22 seconds run out, or earlier if the player presses Settle (提前结算), which is allowed once the target is reached.
- **Target reached:** gain $10 + 3 × act + 2 × round, plus $1 for every full 50% over the target (at most $6). Then the next round's setup begins.
- **Target missed:** lose one life. With lives left, the player gets $4 + 2 × act of aid and replays the same round against the same target; robots, gold and protocols are kept. At 0 lives the run is over.
- After round 3 of acts 1–4 the belt changes to the next act's shape and the player picks 1 of 3 unowned protocols for free. The three are random, except that if the build named in the sidebar (see Lenses) has a payoff protocol the player does not own, it replaces the third choice (marked 流派保底, "school guarantee"). The colorless build's guarantee is Pure White. If every protocol is already owned, the pick is replaced by $15.
- After round 3 of act 5 the run is won. The player can start a new run or continue in **endless mode**: each further round's target is the previous one × 2.6, and the act stays at 5. Lives still apply.

### Protocols (核心协议)

Twelve protocols, each owned at most once. They stay for the rest of the run. Four are tagged as a color build's payoff (the School column); the rest fit any build.

| Protocol | Cost | School | Effect |
|----------|------|--------|--------|
| Mono Focus 单色专精 | $20 | Mono | Printers, shooters and fusers with exactly one lens: power + 15% for each placed robot wearing exactly that one lens (themselves included), at most × 2.2 (8 robots). Counted when the run starts. |
| Tri Rotation 三色轮转 | $20 | Multi | Shooters and fusers: power × 1.4 for each primary that any robot has burst in the last 6 s (a mixed burst counts both colors), so × 2.74 with all three lit. Three lamps beside the score core show which are lit. |
| Prism Mastery 棱镜精通 | $21 | Composite | New orange/green/purple cards × 2.4 power; mixed-color bursts × 2.4; painters painting a mix give an extra × 1.35; fusing a mixed set gives × 1.6. |
| Pure White 纯白协议 | $20 | Colorless | Robots with no lenses work × 1.4 faster. Their Normal shots, normal fusions and wild sweeps (including a fuser fusing two wilds) get power × 2.0; their color bursts and matched fusions do not. Lensless printers print wild 60% of the time. |
| Wild Split 万能裂变 | $20 | Colorless | Every wild sweep also puts a fused wild card (power = the average of the fired cards) back on the belt. |
| Loopback 末端回流 | $22 | – | A card reaching the recycler has a 45% chance to go back to the start with power × 1.8 instead, if there is room there (at most 5 loops per card). In act 5 it applies when a card reaches the end the second time, or when the ring pipe is full. |
| Impatient Blast 急躁爆破 | $18 | – | Misfires score × 1.8 instead of × 0.45 and give +$2. A fuser misfire gives +$2 and outputs a wild of (sum of powers) × 1.25. |
| Dual Resonance 双轨共振 | $20 | – | Robots on dual slots: power × 1.75 and speed × 1.35. A relay there adds 35% to the bonus part of its boost (× 1.6 becomes × 1.81), and a mint there gives × 1.35 energy. |
| Overload 过载拥堵 | $19 | – | While 14+ cards are on the belt, gunner and cannon scores × 1.75. |
| Mint Frenzy 回收狂潮 | $18 | – | Overdrive energy × 2, and +$4 for every overdrive level gained. |
| Streak Engine 热机连发 | $19 | – | Each robot's consecutive bursts and sweeps add +15% each, with no cap (× (1 + 0.15 × streak)). A misfire or a Normal shot resets the streak. |
| Express Belt 高速传动 | $17 | – | Belt speed × 1.35; entrances add a card every 0.8 s instead of 1.2 s. |

"Power" here multiplies printed card power, gunner/cannon score and fuser output. "Speed" multiplies how fast printer, painter and mint cooldowns and shooter reloads run down.

### Blueprints (starting setups)

Each blueprint points at one color build and starts with at most three lenses, none of them on the same robot, so no run opens with composite colors.

| Blueprint | Build | Gold | Robots (all Lv1) | Lenses |
|-----------|-------|------|------------------|--------|
| Standard Workshop 标准工坊 | Free | $20 | Printer at #1, gunner at #3, both lensless | 2 lenses of different random colors in the stash: split them for mono/multi, stack them for composite, or leave them for colorless |
| Mono-Red Refinery 纯色精炼厂 | Mono | $12 | Printer (red) at #1, painter (red) at #2, cannon (red) at #4 | 3 red, fitted |
| Tri-Color Split 三色分工线 | Multi | $10 | Lensless printer at #1, gunners (red) at #2, (yellow) at #3, (blue) at #4 | 1 of each color, fitted |
| Colorless Wild Line 无色万能线 | Colorless | $16 | Printer at #1, fuser at #2, gunner at #3, all lensless | none |

### On-screen information

- **Top bar:** stage (STAGE act-round, plus 大关 X/5 · 小关 Y/3 on wide screens), lives as three hearts (a lost heart breaks with an animation), a segmented score bar with a marker at the current score and "score / target PTS", time left, overdrive level and multiplier, speed 1x / 2x / 3x, mute, 重开, gold, and the start button. On narrower screens the product name and the 大关/小关 text are hidden.
- **Canvas:** belts drawn as a rounded pipe with moving chevrons; cards ease around the corners. Entrances show an arrow, the recycler a recycle sign. Cards are solid color tiles showing their power, with one dot per relay boost (up to 4); wilds have a small diamond, and fused wilds a purple corner dot. Each robot casts a wedge from itself to the belt in its lens color (grey for lensless), and the stretch it reaches is tinted. A robot's ring shows its lenses (one segment per lens slot, a plain grey ring when lensless); the thin outer ring shows reload, cooldown or, for shooters with lenses, patience (blue → amber → red). Loaded chambers sit as small tiles on the top edge. A tag under each robot shows its name during setup and its state during a run (就绪 ready, 装填 loading, 开火/融合 firing, 急躁 impatient, 堵塞 jammed, 供牌/增幅/染色/印钞 for the passive robots). In act 5 the ring pipe is a thin pipe with cards moving up it as small squares. With Tri Rotation, three lamps beside the score core show the lit colors and the current multiplier. While dragging, the target slot previews the wedge it would cast and labels the drop (place, merge, swap, lens).
- **Sidebar, setup:** shop, lens stash with a fitted-lens count (red/yellow/blue) and the current build name, protocol shop, bench, owned protocols, sell zone.
- **Sidebar, run:** two bar charts, score per second and cards produced per second over the last 22 seconds, then a live list of robots ranked by score, with warnings: jammed (堵车), impatient misfires (急躁×n), starving (饥饿 n%, idle time). Lensless shooters show Normal-shot and sweep counts instead of burst and misfire counts.
- **Bottom strip:** cards produced, consumed and recycled per second over the last 3 s, belt fill, one line of advice, and the version dropdown.
- **Tooltips:** hovering a robot shows its stats at its level, its lenses and its description.

## Controls

Supported in the prototype (desktop, mouse and keyboard):

- **Drag** a shop robot onto a slot or bench space to buy it; onto a same-type robot to merge.
- **Drag** a shop lens onto a robot to fit it, or onto the lens stash to keep it; drag a stash lens onto a robot to fit it for free.
- **Drag** a placed or benched robot to another slot or bench space to move or swap it, onto a same-type robot to merge, or onto the sell zone to sell it.
- **Click instead of drag:** click a card or robot to select it, then click the target. Click it again, right-click the canvas or press **Esc** to cancel.
- **Hover** a robot for its stats.
- **Space** or the main button: start the run (setup), or settle early once the target is reached.
- **Top-bar buttons:** speed 1x / 2x / 3x (click the speed you want), mute, 重开 (abandon the run and pick a new blueprint; there is no confirmation).
- **Version dropdown** in the bottom strip: switch between V3 (latest, the default), V2 and V1; **What's new** next to it lists each version's changes.
- The start screen (blueprint choice) lists these controls.

Touch is not supported (untested).

## Win, lose, and progression

- **Win a run:** clear all 15 rounds. Endless mode can follow.
- **Lose:** miss round targets three times in total (each miss costs a heart and replays the round). The run ends and a new one starts from the blueprint choice.
- **Within a run:** gold, robots, levels, lenses (fitted and stashed), bench, protocols and remaining lives carry over. The belt changes shape with each act.
- **Between runs:** nothing carries over. Progress is not saved; reloading starts over.

## Look and sound

- **Visual style:** follows the concept art [assets/art-ref.webp](assets/art-ref.webp) (added 2026-12-10): a dark navy blueprint. The canvas has a fine grid, a coarser grid and crosshair marks. Panels are flat with thin light-grey outlines and corner brackets. Text is monospace, with uppercase English labels split by `//` (STAGE 1-1 // UNKNOWN PROTOCOL, FACTORY SHOP // 整备商店); the game text stays Chinese. Accents are flat red, yellow and blue for the card colors, gold for money and levels, green for a met target. Belts are rounded pipes with a double outline. Cards are solid square tiles. Robots are line-art icons in a round housing on a bracketed panel, with a pale status tag below, and cast translucent wedges onto the belt. Firing draws a thin beam with a bright end point to the "score core" at the top, with rings and floating score text.
- **Sound:** short synthesized Web Audio blips: clicks, drops, merges, coins, a pitch per burst color, a short low click for a Normal shot, a rising chord when the target is met, a fanfare on expansion, a two-note falling tone when a heart is lost, a falling line on defeat. Sound starts only after the first click.
- **Placeholders:** everything is drawn in code (robot icons are small SVG paths shared by the canvas and the sidebar), and sounds are synthesized. No asset files; `assets/art-ref.webp` is only a reference.
- **Language:** the UI is Chinese only.

## Prototype scope

Written when the prototype was imported into this repo; these questions are inferred from the build and should be confirmed by the designer. Does building a short conveyor line of color-limited, impatient robots, then watching it run, make a satisfying build-and-watch loop? Do lenses, patience and belt order create real placement decisions, and do the protocols open distinct builds? Since 2026-12-07 also: does scarce lens collection make each run commit to one of the four color builds, as in the original game?

**In the prototype**

- Full run: 5 acts × 3 rounds with targets, a different belt shape each act (straight, S, three-tier, four-tier, ring bus), 3 lives, victory, endless mode, defeat.
- 7 robot types with 3 levels, merging, scarce lenses with a stash, Normal mode for lensless robots, 6-space bench, selling.
- 12 protocols (shop and free pick on expansion, with a guaranteed payoff protocol for the current build), 4 starting blueprints, one per color build.
- Shop with refresh, gold economy, overdrive gauge, loopback recycler.
- Live diagnostics (sidebar ranking, telemetry strip, advice line), tooltips, drag previews, 1x–3x speed, synthesized sound with mute.

**Deliberately left out**

- Saving, settings, meta-progression between runs.
- Building or reshaping belts yourself; the layout is fixed per act.
- Final art (the reference look is approximated with code-drawn shapes), music, English text, touch controls.

## Open questions

- **Relation to the first Unknown Protocol:** the name says this is a second version. What did the first one try, and what changed?
- **Merging:** two robots of any level merge into the sum of their levels (capped at 3), so Lv2 + Lv2 wastes a level. Keep that, or switch to three-of-a-kind, or two equal levels only?
- **Overdrive reset:** the gauge resets every round. Should part of it carry over to reward economy builds?
- **Target curve:** targets were fitted to a bot, not to people (see Playtest notes). Are acts 4–5 (up to 22 million) right for a human player?
- **Colorless balance:** after lensless robots were allowed to burst on matching cards, the colorless bot went from 22 to 32 wins in 48 runs, level with mono and multi. Its scores swing widely: far over target in act 4, then losses in act 5 where the ring crowds the belt. Is that swing fun or frustrating?
- **Lens removal:** fitted lenses are permanent. Should a lens be removable (to the stash) for a fee, so a build can change course?
- **Lives:** lives never come back. Should clearing an act, or a large overkill, restore one?
- **Canvas size:** from act 4 the floor is 720 units tall and the canvas scales down to fit, so slots and cards get smaller on short screens.
- **Text vs. rules:** a few in-game descriptions differ from the actual rules. Overload says "all output robots" but only gunners and cannons get it. The painter text quotes only its Lv1 bonus. Fix the text or the rules?
- **Lost fused cards:** a fuser's output vanishes if the belt has no room. Should it wait instead?
- **Early settle:** settling early gives up any further gold from mints and the recycler in that round. Is that the intended trade-off?
- **Language:** Chinese only. Add English for a wider playtest?

## Playtest notes

No human playtests yet.

- 2026-12-07, headless bot (not a human): a scripted player per color build (blueprint, lens and robot priorities, protocol preferences) played seeded runs against the real game code with the DOM stubbed out. Targets were set from its no-fail score percentiles. With the final numbers, 24 runs per build: mono 16 wins, multi 15, composite 16, colorless 10 (about 59% overall). Multi most often dies at 2-3; colorless dies mostly in act 5. A 160-run stress test plus 248 endless rounds produced no errors and no non-finite scores.
- 2026-12-07, headless bot, after lensless robots could burst on matching cards (48 runs per build, same seeds before → after): mono 31 → 36, multi 30 → 32, composite 29 → 29, colorless 22 → 32 (overall 58% → 67%). Targets were left unchanged. Stress test again clean (160 runs, 312 endless rounds).
- Balance problems the bot found and fixed before release: fused wilds re-fused by chains of fusers and loops reached about 10^28 × the target (now a card can be fused once); Mono Focus reached × 3.4–4.8 (now capped at × 2.2); split, looped and ringed cards were boosted again by the same relays (now they keep their relay record); Pure White at × 2.8 power and speed made colorless dominant (now × 1.4 speed and × 2.0 on Normal shots, normal fusions and sweeps only). The original 3-act build also had runaway rounds (up to 58,000 × the target at 2-3).

## Changelog

- 2026-12-10: Published as **V3** at the main URL (the new look below). V2 is kept playable at `v2/` with its frozen design doc (`v2/DESIGN.md`), next to V1 at `v1/`. Added the concept art as `assets/art-ref.webp` (compressed from the original PNG).
- 2026-12-10: New look following `assets/art-ref.webp`: dark navy blueprint canvas with grid and crosshairs; monospace UI with uppercase English labels (game text still Chinese); rounded-pipe belts; solid square card tiles with relay-boost dots; robots as line-art icons in a round housing with a lens ring, a progress ring, chamber tiles and a status tag; translucent wedge cones in place of the old shaded strips; a reworked top bar (segmented score bar with a marker, 1x/2x/3x speed buttons, gold at the right); and run-time bar charts for score and card output. Emoji were removed from the canvas, sidebar and dialogs. Rules and numbers are unchanged (the balance bot gives identical results).
- 2026-12-07: Published as **V2** at the main URL. The first version is kept playable as **V1** at `v1/` with its own frozen design doc (`v1/DESIGN.md`); a version dropdown in the bottom strip and on the hub switches between them, with a short summary of each version's changes.
- 2026-12-07: Lensless shooters and fusers now burst (with color effects) when the cards they grab happen to share a color, instead of always firing a Normal shot; unmatched sets are still Normal shots, never misfires. Pure White no longer boosts a lensless fuser's matched fusion (it still boosts Normal shots, normal fusions and wild sweeps). The run sidebar shows burst, Normal and sweep counts for lensless robots. Fixed a crash when a stale lens-stash selection was hovered over a robot, and the expansion pick now gives $15 when every protocol is owned.
- 2026-12-07: Lives, a longer run, and color builds.
  - **Lives:** 3 hearts. A missed target costs one heart and replays the round with $4 + 2 × act of aid; the run ends at 0.
  - **Five acts:** the run is now 5 acts × 3 rounds with new targets, and the belt changes shape every act: act 4 adds a fourth tier, a third entrance and 6 slots (taller floor); act 5 joins the end to the start through a ring pipe.
  - **Color builds:** shop robots no longer come with lenses; lenses come from the lens shelf, the new lens stash or the blueprints. Lensless shooters and fusers now run in Normal mode. Added protocols Mono Focus and Tri Rotation, reworked Pure White, and tagged a payoff protocol for each build, guaranteed in the expansion pick. Replaced the 3 blueprints with 4, one per build.
  - **Anti-runaway rules:** fused cards cannot be fused again, and relay records carry through loops, the ring and fusion.
- 2026-12-06: Fixed canvas text. Canvas font settings used CSS variables, which canvas ignores, so labels drew at the wrong size (robot names overlapped their icons); they now use the real font stacks. Also fixed the printer and fuser icons, which were drawn dark on dark and invisible.
- 2026-12-06: Imported the existing single-file prototype into the repo. Added links to the hub and to this doc, a controls line on the start screen, a tab icon, and the tab title "Unknown Protocol II". Design doc written from the prototype's code.
