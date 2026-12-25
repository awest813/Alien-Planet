# Gap list

Where Colony Alpha is thin, unbalanced or untested, from ten-year runs (Tiny, Small and Medium maps; Peaceful,
Standard and Harsh), 48-day balance runs, 100-player playtests, a newcomer's browser playthrough and code
audits. Each gap says what the evidence is and what would close it. The roadmap (ROADMAP.md) holds the longer
plans.

Tools: `scripts/balance.ts` (seeded colonies, summary; modes `defend`, `craft`, `diplomat`, `surplus`, `pen`,
`biome=`, `map=`), `scripts/years.ts` (the same, a line a year), `scripts/playtest.ts` (100 scripted players with
invariants; `npm run playtest:long` for 120 days), and `npm run test:e2e` (browser tests). Bundle the scripts
with esbuild for speed (see ROADMAP).

## Still open

- **A real iPhone:** the long press on the Work grid passes in WebKit (Safari's engine) with an iPhone's screen and
  touch, and in Firefox and Chromium, but hasn't been tried on an iPhone itself; nor has the game as a whole on a
  phone's own browser. That needs the device.

By design, and not gaps: saves from before version 16 can't be loaded (the game says so); island colonies have
the hardest start (see below); marriages rarely end.

## Closed in this pass

- **The map's look** (every land, season and time of day looked at in the browser; drawing only, the sim untouched):
  - Ground met in hard squares of noise. Each kind now creeps over the edge of the next, with foam along the shore,
    and open country has broad lighter and darker patches (left off in Chromebook mode, and once the
    frames run slow).
  - Rock read as brickwork and walls as flat tiles. Both now join up with what's beside them, show a face to the
    south and throw shade; a door in a north-south wall is seen from its side.
  - One boxy tree became five kinds by land, with crowns over the tile behind and art for each season (bare in winter).
  - Crops, bushes, animals and colonists redrawn; colonists have hair and skin of their own, going grey at 65.
    Furniture and items have light, shade and an outline.
  - Windows and firing slits sit in the wall line, fences and gates join only where the fence goes on, and roads have
    worn edges. Fighters show their armor and the weapon in hand (a colonist's when drafted or hunting), and arrows fly.
  - Pieces that read as something else are redrawn as pixel grids (`pictures.ts`): spear, bows, milk, pottery, cotton,
    stone, tool kit, stove, wind turbine, armchair, fishing spot and icebox. Brick floors and carpets run on from tile
    to tile. The app icon and favicon are the game's own ship (they were a template's fox and a blank square).
  - The minimap takes its ground colours from the map's: each land's own grass, autumn, and snow while it lies. (It was
    green all year.)
  - Cost, on an XL forest drawn in software (no real GPU was to hand): normal mode takes about a third to a half more a
    frame, over half of it zoomed in being the patches, one full-screen picture. They go by themselves once frames run
    slow, on any screen (the watch for that had only run on high-density ones), before any sharpness does.
  - Building the biggest map takes about 280 ms (350 before the new art), and the turn of a season about 30: the
    pictures of ground meeting ground had been working out the same edges pixel by pixel each time, and every tree had
    been redrawn whole.

- **More animals:** ten new kinds, each in the lands it suits: stray cats and dogs everywhere, bison, bears and goats,
  sloths and tigers in the forest, camels and tortoises in the desert, penguins on the tundra.
  - Tame dogs, bears and tigers guard the colony like boars and wolves; a tame cat cuts the chance of vermin to about
    a quarter; goats, bison and camels give milk, penguins and tortoises eggs.
  - Tame cats and dogs are pets: each has a name, cheers up whoever is awake within four tiles, and is mourned for two
    days when it dies, slaughtered or not.
  - Tigers hunt deer, boars and goats; wolves take goats and penguins too, and foxes penguins. How much wildlife a map
    holds is unchanged, so the older kinds are each a little rarer.
  - Strays and loners (cats, dogs, sloths, tigers, bears, tortoises) don't count when the neighbours mind the last of a
    kind being hunted: one often comes alone. Predators are drawn back only by game the land's own hunters eat.
  - A tame animal's collar sits at its neck, whatever its size and whichever way it faces, and the tile card says what
    each kind is good for.
  - Checked against the old mix on the balance harness (60 temperate colonies of 24 days each way): deaths, starvation,
    raids and colonists downed in them came out no worse.

- **Speed of big colonies:** four grown colonies (15 colonists, 192×192, days 45 to 70), each loaded, warmed up and run
  for 15,000 ticks, in ms per 1,000 ticks against the budget of 60: 67 to 46, 75 to 52, 90 to 55 (idle and hungry) and
  90 to 53 (a raid of 13). (Timed that way, as a game is played, all four were over; the best of short replays had made
  two look fine.) Play is the same tick for tick: 24,000 ticks of each, with a raid, end in the same save. What did it:
  - Colonists, animals and raiders laid out with the same fields in the same order (`layout.ts`): about a quarter.
  - A tile's column and row looked up, not divided; fewer passes and lists in the animals', fights' and pathfinder's
    loops: 11 to 18%.
  - Searches for work look only at the kind of building they want, not every field and wall: up to 5%.
- **An empty larder:** colonists starving with nothing to eat carried on building, researching or pitching horseshoes.
  Now they leave that for the nearest ripe crop or berry bush (marked or not), a fishing spot or marked game, whatever
  their work priorities; fires, the hurt, hearths running low and baking still come first, and unmarked animals are left
  alone. Only at zero food, not when merely hungry. Hours starving over 36 days: 48 harsh colonies 6,520 to 4,274, 24
  standard ones 1,573 to 638. Mood is level or a little up. Deaths among the harsh ones went from 7 to 10 (old age 2 and
  3), and in standard ones stayed at 1. In half of those harsh colonies run again, one death came within a day of a
  search for food, of marsh fever. Playtests: 100 of 16 days, no crashes or broken invariants, 3 colonies lost (5 before).
- **Arming, helpings, and feeding the helpless** (100 playtests of 16 days: no crashes or broken invariants, 5 colonies
  lost, as before):
  - Spare weapons and armor were taken nearest first, so a colonist went through a knife and a short bow on the way to
    the longbow. The best is taken at once now, a little less for the walk.
  - Someone famished took one loaf, which fills not half a stomach, and was soon back for more. They take as many small
    meals as they've room for.
  - After a bad raid every doctor went from wound to wound while the downed starved beside a full larder. Once someone
    else is tending, the starving are fed. 16 set-up colonies with four down and two doctors: first fed after 0.4 hours,
    not 1.1; hours starving 101 to 64; wounds waited a little longer (440 to 480 wound-hours); nobody died in either.
  - Working out regions and rooms afresh (whenever a wall goes up or rock is mined) takes about a third less time, with
    play the same to the tick.
  - Not moved by any of it: 24 harsh colonies × 36 days went from 4,319 to 4,425 hours starving, survivors 143 of 145
    to 144 of 146, mood level. Most of that hunger is colonies with no food at all. A grown colony's speed (15
    colonists, 192×192) is level within the noise, at about 70 ms per 1,000 ticks against the budget of 60.
- **Crafts, evenings and speed** (an audit of crafting, recreation, simulation speed and drawing; 100 playtests of 16
  days on mixed lands had no crashes or broken invariants, and drawing takes about 3 ms of script a frame):
  - Iron tool kits were the same as granite ones for twice the materials: they now come out four points of quality
    finer (though only a maker's skill makes a masterwork), and a kit is picked for its quality as well as for being
    near. Jewelry, good only for selling, earned less for the work than stone tools: it's worth 68 silver, not 48.
  - A bill could stall and say nothing: its materials kept for buildings still to go up, no wood in the kiln or
    smelter, or no cloth to mend with. Production says so now, and lists its bills by bench.
  - Chess lost to the horseshoe pin every time, both being games and the pin quicker. What a colonist did last counts
    for less when they choose again, and a little whim decides between near-ties. 20 colonies × 48 days: chess 206 to
    310 hours, colonies that never got to chess 13 to 9; mood (57.5 and 57.3), survivors (123 of 126 and 120 of 124)
    and recreation under 30% (16.9% and 16.2% of hours) level.
  - Fun cut short by nightfall, rain or bedtime left nothing behind it, however long they'd been at it. It does now.
  - Raids and everyday moods made lists for every raider and colonist every tick only to look through them once. A
    72-day colony of 15 on a Large map, raids included, runs a little under a tenth faster, tick for tick the same
    (medians of seven runs, 69 and 63 ms per 1,000 ticks, on a noisy machine). A raid on a three-day colony is no
    faster or slower that could be measured (about 50, budget 60).

- **A furnished recreation hall went mostly unused** (six colonies given a full hall, 20 days each):
  - Colonists weighed up only the six nearest things for fun, so a few sculptures by the door hid the rest. They now
    weigh the nearest three of every sort.
  - The quickest fun always won, and books, tea and cards sat idle. Everyone now has a favourite pastime.
  - A stage saw no play in 120 colony-days, and there were no concerts. Someone able to give a show now seeks one out
    of an evening when there's been none for two days.
  - In the same hall afterwards: 4 plays and 16 concerts, up from none and one before the favourites and shows went in.
    Over 140 ordinary colonies of 48 days, survival, mood and recreation are level; hungry hours per colony have the
    same median (22) and a mean up from 31 to 37, from a few bad outliers (1.6 standard errors: worth watching).

- **Crafting, building, art and recreation were thin:** steel, pottery and glass were researches with little to make,
  art was sculpture alone, and a colony past its first year had little new to build for its evenings.
  - 24 buildings, 12 goods, 14 recipes and 5 researches: a loom and a tool cabinet; painted, glazed, woven, forged and
    stained-glass art; books, sketching, tea, billiards, skittles, a swing, a hammock and a hot bath; and a stage for
    plays. Finer art gives more to whoever looks at it. Two goals: put on a play, and make four forms of art.
  - Balance, 12 colonies over 48 days, before and after: 73 survivors and no colony lost in both, mood 56.0 and 56.3,
    recreation under 30% for 18.4% and 18.1% of hours, starving hours 369 and 411. (These scripted colonies build
    little of the new content.) The playtest's artist now builds it: 60 playtests, no crashes or broken invariants.

- **Freezing with no warning** (from 100 playtests on mixed lands, 16 days, and ten 120-day colonies: no crashes or
  broken invariants; the colonies lost were all to hypothermia, and the balance runs on XL, desert and a Harsh
  island lost none to it that they weren't told of):
  - A spring cold snap (from day 3) with nowhere warm to go was only "keep colonists warm indoors": now, as winter's
    warning says, there's nowhere warm, and the campfire is a click away.
  - Clothes falling apart were a single line in the log, and a colony gone naked by its fourth winter froze to the
    last colonist beside its fires. Anyone with nothing to wear is now an alert in the cold or with winter near,
    with the next step to clothes (Tailoring, a crafting bench, or Production).
  - `scripts/balance.ts` takes `days=` and `seeds=` as its usage line says (they were read only as the first two
    bare numbers, and named they ran no colonies at all).

- **Sports, music, settings, farming and raids** (an independent audit of each, every finding checked by running
  it; then 48-colony harness runs before and after):
  - **Farming:** crops were sown on a mild afternoon and killed by the night's frost: in a cold snap (more than
    half of those sown during one), in the tundra's autumn (half of its autumn sowings), and in unheated glass
    greenhouses all winter (sown and frozen every day). Sowing now walks the fortnight's forecast hour by hour
    (growing by day when it's warm enough, never in winter) and sows only what will ripen before a hard frost; a
    greenhouse needs a heater in winter; poplars, frost-proof, are sown any time (they stopped at midsummer).
    Tundra: days with crops killed by frost 111 to 69, hunger and mood level. A crop's card says when it will be
    ripe by the forecast, or that a frost may take it first, and what holds it back; bare ground in a field says
    why it isn't sown. The glassmaking, sun lamp, winter and grow-tool texts say what's true (sand grows; a
    greenhouse needs heat).
  - **Recreation:** colonists chose the quickest fun every time, and the horseshoe pin took nine hours in sixteen
    while "Same old thing" was felt half the time; the choice now weighs what's been most of their fun lately.
    Concerts needed someone nearly bored at that moment, so four ten-year colonies heard none; a concert now draws
    anyone in an "anything" hour with some fun owed them, from everyday work. They don't start with raiders about,
    stop when raiders come, and the harp's quarter more holds at a concert. 96 colonies × 30 days: concerts 13 to
    78, "Same old thing" -0.5 to -0.3, "Varied recreation" +0.3 to +0.45, mood level or up, hunger level. (An
    evening hour of recreation in the default schedule did more for mood and concerts but raised hunger: left to
    the player.) Recreation buildings' cards say their kind, pace, seats and who's at them.
  - **Settings** (from the audit): only what was changed is kept (the screen-sized defaults froze at the first
    change); the pause, pan speed and effects labels say what they do; touch screens don't see settings that do
    nothing there; toasts follow "Notifications stay"; reset asks first and keeps the sound and the last new
    colony's choices.
  - **Raids** (from the audit, all in the new carrying off): no body left for someone lost far off; the price
    fixed when they're taken; whoever was tending them lets go; never the last who could look after the rest;
    only raiders who got away carry anything off; no deals while their people attack.

- **Finishing the gap list:**
  - **Raids run in budget.** `scripts/perf.ts raid` sends a raid of twelve into a three-day colony on the largest
    map, the same raid every run. Before: 59 ms per 1,000 ticks (best of three; 39 on a Medium map). Three
    searches went over the whole map for a handful of tiles: for somewhere indoors to carry or crawl the wounded
    (a fifth of the raid), for the edge when fleeing or leaving, and the rooms' contents measured again for
    every drop of blood. Each now looks only where the answer can be, giving the same answers (a test checks
    them against the whole-map searches, and harness colonies play out identically): 38 ms (Medium 22), the
    quiet colony 37 to 33. A game's first raid is slower (70-80) as the browser compiles the fighting's code.
  - **Timings are checked by a machine.** `npm run perf` times the quiet colony and the raid against the
    budget, failing a quarter over (timings vary by a fifth from run to run); the weekly playtest runs it.
  - **The long press** is tested in WebKit and Firefox as well as Chromium (it was Chromium's alone).
  - **Raiders carry off the fallen.** Raids came close but never killed: on Harsh, 45 of 48 colonies had half or
    more of their people down at once, about 20 colonists downed a colony in 48 days, and only one or two bled out
    in 144 colonies (raiders pass over anyone down; doctors patch them up). Ten-year Harsh colonies took 27-34
    raids and lost nobody to them. Now raiders who overrun a colony (everyone down: about a raid in four on Harsh,
    one in seven on Standard) may take one of the fallen adults with them: 35% of the time on Harsh, 15% on
    Standard, never on Peaceful, never the last colonist. The Factions screen and an alert give six days to buy
    them back (tribute's price) or exchange a prisoner of theirs; some slip away; the rest are never seen again,
    and mourned. Over 96 colonies × 48 days, the harness paying or exchanging as a player would: on Harsh 83
    taken, 52 bought back, 14 exchanged, 6 escaped, 9 lost (one colony in eleven), mood level (53.8 and 53.0
    against 54.0 and 53.1); on Standard 14 taken and 1 lost, mood level. Harsh's description says so.
  - **Islands are the harder start, by design:** about twice a valley's starving hours and mood a few points lower
    (51 against 54-55), from the island itself: little room to farm, the timber across the water. The new-colony
    screen now says so ("a harder start").
  - **Separations, elders, late mood and dealings,** measured again in four ten-year colonies and today's seven
    others: 10 weddings and no separations (a marriage parts only after six days soured, under 10 opinion each
    way; a test covers it), so they are rare by design; mood in year 10 is 58-67 (the list had 47-52); every
    colony had elders in some years, the oldest 67-71, and four of seven saw deaths of old age. The Meadow Kin
    ended at goodwill 100 in one of four, but goodwill that high now buys food, a settler or fighters, and drifts
    down above 75; settlers bought: one in four, the harness's population at its cap the rest of the time.
  - **Island colonies freezing:** the harness built its 9×7 hut on the nearest open ground, which on a small
    island was across the ford, the boat's timbers carried over a log at a time; some had no walled bedroom by day
    10 and the first deep cold killed whoever slept out. It now builds on ground reached dry, 7×5 if a 9×7 won't
    fit (as a player would; "anyhut" for the old way). 48 colonies each, 30 days: temperate islands 6 frozen and a
    colony lost to none, no walled bedroom by day 10 in 8 to 1, mood 50.4 to 51.0, breaks 46 to 36; desert islands
    5 frozen to none, 11 late to 8, mood and hunger within the noise.
  - **Goals:** the 10-15 goals ten-year test colonies miss are the harness's doing, not the game's: it builds no
    smelter or kiln (so no iron, steel or last research), sandbags, icebox, memorial or tame animals, and doesn't
    shelter everyone the first night; a third generation came by year 20 on a Medium map. Every goal says how in
    the Goals panel (a test now holds that, the ones shown after a death included, and that a goal's tool exists).

- **An audit of the last passes** (ten years in three colonies, before and after today's changes; a review of the
  code):
  - **Ten years:** all three colonies hold up: mood on average 45 / 56 / 52 (before: 45 / 45 / 51), fewer hours
    hungry, the same raids and deaths of old age, and one death of heatstroke in a heat wave (one of three).
  - **The bridge alert** measured from where soaked colonists stood when it was checked, home by then, not from
    where they waded: a bridge ordered at a far ford was asked for again for three hours, and one across a pond by
    the hut hid it. It now asks about the fords they were soaked at in the last three hours, and stops for each
    one with a bridge built or ordered beside it.
  - **The clock's pace:** a new speed clears "≈2.6×" at once (the old speed's figure stayed up to three seconds,
    and the next one mixed the two).
  - **Tests:** "no snow on a mild day" ran the whole colony for 120 days (five seconds; it timed out on a busy
    machine); it steps only the weather now, through four years in three biomes, in a tenth of a second.
  - **The balance harness** tried bridging a river's ford ten times each morning, not once.
  - **Heat, and the desert:** one colony in three lost someone to heatstroke over ten years; across 192 colonies of
    48 days (standard and desert), nobody did. The desert looked hungrier on the day's changes in the first 48
    colonies (118 starving hours a colony against 73); over 144 it isn't (median 39 both; mean 75 against 69; more
    than 300 hours in 4 against 6; mood up 0.9; breaks 64 to 50). What starves a desert colony is the winter: sand
    ripens crops slowly, so sowing stops well into autumn, and a colony with no stores goes hungry until spring.
    The warning before winter now says how much food is stored against its six days ("Winter in 3 days, and 1.9
    days' food stored for its 6 days (nothing grows outdoors)"), calm when there's enough.
  - **Small things:** "Days of rest" in the village's policies spaced like the others; the keyboard-orders test,
    which held an arrow for a fixed time and failed on a busy machine, holds it until the view has moved.

- **Animals, hunting, time, state and energy** (wildlife over 30 days in four settings; colonists' rest sampled
  hour by hour in three one-year colonies; the clock under load; the interface's state on ten-year colonies):
  - **Energy:** everyone was tired (-5) from 20:00 to bed and for the first hour or two asleep, every day, whatever
    they had: a flat -0.8 on mood nothing lifted. Tired is now felt awake, and rest lasts twenty waking hours (tired
    about 21:00). 48 colonies each, standard / harsh / tundra: "Tired" -0.8 to -0.3, mood up 1.1 / 1.2 / 0.3,
    breaks 10 to 10 / 12 to 14 / 21 to 14.
  - **Time:** a day is four minutes at 1×, one at 4×. On a machine that can't keep up the game slowed itself
    without a word; now the top bar shows "≈2.6×" beside the speeds when it runs under 85% of the speed chosen
    (over three seconds; pauses and emergency stops don't count).
  - **Animals and hunting:** prey dips under hunting and comes back without it (breeding in spring and summer,
    grazers wandering in); predators come and go (unfed, they move on in two days; the storyteller sends new
    packs), so few are about late in a month, by design. Maulings (boars that fight back, maddened packs) are
    about -0.3 on mood: a danger, not a tax. Left as they are.
  - **State:** the interface's state for a ten-year colony builds in about 2 ms (five times a second while the clock
    runs), keeps what didn't change, and a save of it (4 MB, 5 ms to write, 70-80 ms to read) comes back identical.
  - **Raids:** raiders and allies search for their way with a weighted estimate: a big raid 98 to 77 ms per 1,000
    ticks, playing the same.

- **A balance matrix, and islands** (16 colonies × 30 days in each of twelve settings, then 48 and 48 fresh for
  what stood out):
  - **The matrix:** peaceful, standard, harsh (with and without defending), river, island, desert, forest, desert
    island, harsh tundra, a medium map and a crafting colony all keep nearly everyone; mood 50-54 in all but the
    islands (48); hunger highest on islands and in harsh colonies that hold behind their walls (the ravagers, as
    meant).
  - **Islands:** "Got soaked wading" was the biggest thing between an island's mood and a valley's (a -2 for
    three hours with every ford crossed). Now nobody minds a wade on a hot day (20°C and up); an alert says to
    bridge the fords when colonists keep getting soaked, the bridge tool one click away; and an island landing
    brings the boat's timbers (100 wood). Measured on two sets of 48 island colonies, with the harness bridging
    its ford as the alert says: mental breaks 48 to 31 and 24 to 20 (desert islands 34 to 30), hunger 85 to 64
    and 46 to 41 colonist-hours a colony (desert islands 75 to 90, within the noise of others). Rivers, bridged or
    not, are within the noise of each other and near a valley.
  - **The harness:** bridges a ford on islands and rivers (day 3, "nobridge" not), and reports wading steps and the
    day each colony first has a walled bedroom. Some island colonies (one in six; desert, one in three) had none by
    day 10, and the first deep cold killed whoever slept out: the harness's 9×7 hut finds no room on a small
    island and goes across the water, where a player would build smaller.

- **Weather, sun and wind** (four years of weather per land, hour by hour; the balance harness on 48 seeds and 48
  fresh ones, before and after, default and tundra):
  - **Fixed:** droughts of two to four days took a third to two thirds of every six-day summer (now a day or two);
    fog came at any hour (now mostly of a night and a morning, lifting through the afternoon); solar panels gave
    as much in a storm as in sun, and spring and autumn sun was summer's (now cloud dims them and the seasons step
    down, about a fifth less a year in temperate land, which turbines make up in the wet); snow lay all winter
    whatever fell (now it settles and melts, and is saved); rain at about freezing is called sleet.
  - **One wind:** turbines, the sound, the rain's slant and the snow's and leaves' drift, and the top bar.
  - **Tried and taken back:** turning rain to snow two degrees higher (so no rain ever showed below freezing) sent
    nobody indoors on the tundra's coldest wet days, as cold rain does: five froze to death across 96 tundra
    colonies, against none. With the old line and sleet on the label: tundra hunger the same or better (55 to 51
    colonist-hours a colony over 30 days; the worst tenth 104 to 82), two frozen in one colony on one night, mood
    level; default colonies level on the fresh seeds.

- **The build bar, and five new buildings** (balanced against what was there, and weighed in the harness with a
  new `newbuild` mode over 16 seeds and 30 days, with and without `defend`):
  - **The bar:** Furniture (14 tools, beds beside the harp) and Production (14, wrapping to a second row) are
    split, into Furniture and Recreation, and Production and Farm & food: twelve tabs of at most eleven tools. A
    building's cost in the hint shows what the colony has against it, in red where it's short (only a drag had
    said so). Under 1180px the map buttons beside the tabs show only their icons, so the tabs keep one row.
  - **New:** a wind turbine (Power, Electricity: 700 W rated, about half that on average with the weather, night
    and day; a solar panel gives about 450 W, all by day; nothing under a roof), a park bench (Recreation: wood,
    relaxing, no quicker than a walk), a bookshelf (Furniture: research at a bench within two tiles 15% faster,
    one counts), a barricade (Security: wood cover from the start, worse than sandbags) and a stone fountain (Art:
    fixed beauty short of a large sculpture, for fewer blocks and no artist).
  - **The harness:** mood the same within noise (about 52 either way, standard error 3.4); research up 0.8
    projects in 30 days, with the bookshelf placed by the bench in most runs; nobody lost to raids with
    barricades, but a colony holding behind them from day 4 has its fields ravaged four times as often (53 times
    against 13) and goes hungrier (114 colonist-hours against 34): the ravagers doing their job, said in the barricade's hint.
    Barracks ended less impressive in the new mode (22 against 32, and 17 against 23), from mess, not anything built there.

- **Chromebook mode** (on by itself on ChromeOS; checked in a browser posing as a Chromebook at 1366×768 and 125%,
  in Chromium, Firefox and WebKit): the map at 30 frames a second and the page's resolution, fewer effects, and
  a touchpad's two fingers moving the map with a pinch to zoom. For every laptop: a touchpad's run of small
  scrolls zoomed a full step each (wildly fast), now in proportion (a mouse's notch is still the old step,
  whatever the browser counts it as); + and − zoom; Backspace does what Delete does on a tile (a Chromebook has
  none); on a short screen the minimap is smaller, so the goals above it show more than a heading. Not shown here:
  the power saved. This machine draws in software, which keeps every core busy whatever is drawn; the cap and the
  page's resolution are what a real GPU draws less of.

- **Browser compatibility** (the build's targets, Chrome/Edge 111, Firefox 114, Safari/iOS 16.4, checked by
  scanning the code against them (eslint-plugin-compat and es-x with type information, doiuse for the CSS), and the
  browser tests run in Firefox 155 and WebKit 26.6 as well as Chromium): every JavaScript built-in is in the
  targets. Found and fixed: without WebGL the game died on its first frame with a blank page (the ground layer
  needs it), and now says what's wrong; in Firefox, a dialog opened from the keyboard on a button focused from
  script (F6) didn't give the focus back; :has(), which Firefox only has from 121, is gone from every desktop
  rule (classes instead; the phone-only ones stay, Firefox on Android updates itself); the scroll fades carry
  Chrome 111-119's -webkit- mask. The browser tests run in all three (the long press, driven through Chromium's
  DevTools, only there).

- **Twelfth pass: sound and the look of the map** (the sound engine driven in a browser and its levels measured
  from an analyser, one source at a time; screenshots of a five-year colony in every weather and season, in a
  raid and at each zoom; a reviewer's read of the session's diff):
  - **Sound:** a quiet soundtrack in the colonists' key, following the hour, winter and danger, ducking under a
    colonist's playing (its own switch in Settings). Work is heard (an axe, a pick, a hammer, keeping time with
    the game's speed) and a fire crackles; musicians, fights and work sit left or right; the wind gusts. A
    limiter catches peaks (the first settings raised everything by 4 dB, measured). Alerts are louder (a raid's
    horn was quieter than one lute) and the same cue twice at once plays once. The title screen says whether
    sound is on.
  - **The map:** rain slants and splashes, a storm under a darker sky; fog drifts in soft banks; leaves blow in
    autumn and fireflies blink on summer nights; chips, sparks and dust fly where colonists work. Raiders' and
    downed raiders' names keep clear of colonists'; stack counts are left off below zoom 1.4, where they were
    unreadable boxes.
  - **From the review:** the speed keys no longer restart the clock behind the fallen colony's screen; a
    notification about someone since dead goes to where they fell; a building drag no longer counts the stores
    every frame.
  - **Accessibility and a soak:** an automated scan (axe-core) of every screen is clean: three texts under 4.5:1
    contrast fixed, the colonist card's body reachable by keyboard, the map, colonist bar and minimap labelled
    landmarks. A five-year colony run at top speed in a browser holds its memory flat (about 86 MB, no growth in
    page or scene objects), and 120-day playtests of twelve players saw no crashes or broken invariants.

- **Eleventh pass: the interface** (a visual review of every screen at seven sizes, from a phone held either way
  to a wide desktop, and a review of how the game feels to use; each change checked in screenshots):
  - **Seeing:** a busy colony's stores read as a field of "50 50 50": a full stack's count shows only zoomed well
    in. Colonists' names no longer overlap in a crowd. Panels are solid (the map's names showed through), with a
    soft edge where one has more to scroll. A chosen speed, tool or tab is a tinted fill, apart from the solid
    accent of the one thing to do. Headings, explanation widths and Production's columns are evened out.
  - **Doing:** notification cards let the map have its clicks (they swallowed right-click moves and build
    drags), close with a ✕, and take the camera to who or where they're about. Alerts that name a fix open it.
    A building drag shows how many and what they cost against what's in store, red when short, and a click that
    places nothing says why. A selected tile's card has buttons for its orders (Cancel, Mine/Chop/Forage,
    Deconstruct, Forbid/Allow; Delete cancels or deconstructs). Production lists what can be made now and folds
    what research hasn't unlocked. The Log says when. Speed keys work behind a screen that leaves the game
    running.
  - **Phones:** the top bar is a row shorter (on screens 390px wide or more); Factions rows stack instead of
    squeezing each standing to a word a line; Menu leads the top bar; the new-colony form keeps Start in view
    held sideways too. The pause menu and Help are titled for what they show.

- **Tenth pass: the late game and its endings, and a review of the mid-game fixes** (a player from ten-year saves
  through the beacon, the ship, sieges, the great beast, thieves and both endings, on a desktop and a phone; a
  reader with the last pass's diff; each finding first seen failing):
  - **The late game:** raiders took the names of colonists won over from their side ("Rook-eye died of their
    wounds", then "Rook-eye is telling the old stories"); the beacon goal offered a second beacon when the first had
    no power, and the card skipped ahead to the ship for all five days of the signal; thieves running off with the
    silver dropped out of the alerts, and the great beast's alert came eighth, out of sight (threats now come
    first); the winter harvest pointed only at Glassmaking when sun lamps do it; the wealth goal said buildings
    count (only goods do); the Ship button was off a phone's top bar; boarding was followed by "Next: Generations
    goals"; a quiet beacon still drew 400 W; the fallen colony's screen had no way to read its story; the Research
    screen listed requirements already learned; "Fire destroyed a armchair".
  - **The review:** an animal that snapped at its tamer counted as a fight (Draft all, and Q drafted everyone);
    the starving-drafted alert's Q advice was wrong in a fight; a group move to where nobody could go said
    everyone was on the way, and one to a wall did nothing; the bread goal skipped the stove; livestock marked
    for slaughter showed the hunt goal under way; stories carried on past bedtime seated whoever was on the way to
    bed; the keyboard's wide camera bounds never narrowed zoomed right out.

- **Ninth pass: the middle game, and a review of the last two passes** (a player through phases 3-5 at real speed,
  three raids, two packs and the great beast; a reader with the last two passes' diff; each finding first seen
  failing):
  - **Fights:** colonists left drafted after one animal fought back starved with the stores full (drafted, nobody
    eats), Q drafted everyone else, and the Stand down button had gone. With nothing attacking, Q and the button
    now stand everyone down, the button stays while anyone is drafted, and a drafted colonist's hunger says so. A
    right-click with nobody selected sends everyone drafted, each to a tile of their own (one at a time, placing
    seven took fourteen clicks).
  - **Goals:** bread and iron went on asking for their research, or the first step, to the end; they move on
    (millstone, grain, Production; kiln, bricks, smelter, ore). A label naming its research drops it once learned.
    A hunt or taming marked shows as under way; the great boar's request says when it's marked or fighting back.
  - **Smaller:** a cold snap now says the crops in the open may die (66 did, unannounced, two days before winter);
    Capture on the Prisoners screen took everyone on the same tile; "made a excellent recurve bow".
  - **The review:** a dead parent never showed a child born after them; stories by the fire past bedtime were
    dropped on loading; weapons in older saves kept a stray condition (half a year in the rain, or nine days); the
    first nudge of the mouse after arrowing to the map's edge snapped the view back.
  - **Left as found, since looked at:** a save loaded on a device that has never played opened on the welcome
    help, first-night advice and all (it's only for a colony on its first day now). Fires do burn wood all year
    (a campfire is lit), but the firewood alert waits for winter to be near; a summer "firewood running low" wasn't
    seen again.

- **Eighth pass: a review of this session's own changes, and the long game** (a reader with the diff and no
  context, each finding first seen failing; ten- and thirty-year runs measuring the save, memory, speed and a
  hundred sanity checks a year, which found nothing broken):
  - **The session's own bugs:** after an emergency stopped the clock, the frame's owed ticks ran on with it stopped
    (or all at once on resuming); focus after a chain of dialogs went to a top-bar button from long before; a
    locked door was taken for something built across it; the keyboard's cursor couldn't reach a third of a small
    map's columns; a storyteller drafted just before a save went back to telling on loading; holding Enter
    repeated it; a French keyboard's top row didn't pick speeds.
  - **The long game:** the interface built every dead colonist over again five times a second (by year 30, more of
    its work than the living); a fallen raider's gear lay where it dropped for ever (about 500 stacks by year 30,
    each slowing every search for an item), and now wears away in a month left out in the weather; the Work grid
    is one Tab stop; scripts/years.ts runs again, and gives the save's real size.
  - **Since fixed: item searches walked every stack.** The world now files stacks by item type, and every search for
    particular things (food, a bow, the wood a blueprint wants, an ingredient, clothes, what can spoil, what some
    storage would take) looks only at those. The same colonies play out identically; a year-10 Medium colony runs
    at 37-46 ms per 1,000 ticks against 48-55, about as fast as in its first year. Only the colony's totals, thieves
    and vermin still look at every stack.
  - **Left as found:** dead
    colonists' full records and everyone's opinions of them stay in the save (about 2.6KB each); the history
    graphs keep a row a day (16KB by year 30). Saves stay near 1.1MB on Medium and 0.3MB on Tiny over ten years.

- **Seventh audit: accessibility, a newcomer's first days, and what earlier audits left unconfirmed** (an
  axe-core sweep and keyboard-only play of every screen; a newcomer following the goals through two phases on a
  desktop and a phone; each finding first seen failing):
  - **Without a mouse:** there was no way to give an order on the map. The tile in the middle of the view is now
    the keyboard's cursor (the arrows show it): Enter starts an area there and Enter again marks it, or with
    Select inspects it. Focus fell to the page after Menu, Settings, back, Resume; the Schedule grid was a Tab
    stop an hour (a hundred presses); the title screen let Tab wander off; the Hide button sat in a tab list.
  - **Seeing it:** in high-contrast mode nothing showed which option was chosen (speed, tool, difficulty, tabs)
    and the bars were empty; the schedule's letters were 2.6:1 on Sleep's blue; a changed production target
    wasn't announced.
  - **A newcomer's first days:** a campfire in a hut's corner made it no shelter at all (the goal stuck, a false
    alarm every evening); one just inside the door shut everyone out while the alerts blamed a gap in the walls;
    the cloth goal offered a second bench to the end; a goal met while paused read "under way"; on a phone the
    notices covered the goals drawer; Wood left the top bar at none while an alert asked for it.
  - **Left unconfirmed before, fixed:** a ship that turned back with everyone away "found no beacon"; a smashed
    generator lost its fuel; a trade of NaN or a fraction passed the checks; traders were announced as arrived
    while packing up; the lesson board could be one the teacher couldn't reach; the leader's bar counted years
    from the landing; All items started off a 360px phone's edge.
  - **Left as found:** the Work grid is a Tab stop a cell (14 a colonist); the skill numbers on its brightest
    cells are 4.4:1.

- **Sixth audit: the systems the last two read least, and the interface** (two readers, each finding first seen
  failing in a test or the browser; a busy day-37 Medium colony looked at on a desktop, a tablet and a phone; 100
  scripted players over 120 days):
  - **A crash:** a maddened pack, or the great beast waking, crashed the game when everyone it could reach was in
    a pen (animals don't pass gates). It doesn't come.
  - **The colony's life:** a child born in the colony took their first steps with a short bow, and shot at
    animals with it; a tended wound kept someone off an expedition until it healed; "one baby at a time" held
    only one of a couple; the great beast's fury ran out early on a small map (its wait at the edge came off it).
  - **Saving:** stories by the fire under way at a save were counted as told on loading (the fifth audit's fix),
    so a save and a load changed the game: the scripted player who reloads every three hours saw it ten times.
    The circle carries on where it was instead.
  - **The interface:** Production's + buttons ran off a phone's dialog (a target could be lowered but not raised);
    deadlines rounded up (25 hours read "2 days"); the tile card's freshness ignored how fast food spoils there;
    Ransom was offered while the prisoner's people attacked, then refused; the only grown-up at home was offered
    to lend, then refused; traders packing up were "on their way"; an expedition past its day was "back in about
    0 days"; the Research screen never reached all learned; "1 walls and doors still to build".
  - **Left as found:** the All items list on a 360px phone starts 4px off the left edge; keyboard focus after
    Menu, Settings, Back and Resume goes to the page, not back to the Menu button (not tested); goods sold to
    traders and bought back, the island hunger and the raid speed are as above.

- **Finishing the gap list** (each found in a balance run or a timed raid, and fixed with a test):
  - **Raids were slow on big maps:** a charging raider or ally searched for a new path every 30 ticks even
    while the one it had still led to its target; it keeps it now, and the pathfinder's estimate for a cluster
    of goals costs one goal, not nine (the same paths). Three saved Medium-map raids: 67-75, 74-82 and 84-88 ms
    per 1,000 ticks to 57-60, 71-74 and 48-58.
  - **A colonist boxed in by what was built round them** (walls on two sides, a hearth and a banner on the
    others, a diagonal between walls the only gap) stood there a month, starving, with food a room away: the
    stranded check counted any open neighbour, and only ran when something was taken down.
  - **Island colonies starved by their lake:** the colony's provider waited for a roof over everyone before
    fishing, and on a desert island the hut took two weeks. See Still open for the numbers.
  - **Locked out of the beds:** four of five colonists in a desert river colony froze in a cold snap outside
    the only room, its door opening onto rock and the fifth inside with the beds; the alert for beds out of
    reach only spoke when nobody could get to them. It names who can't now. (The harness had built the door
    onto the rock; it looks first now.)
  - **The old-save tests loaded a blank map:** a save through JSON keeps each layer as {"0": …}, which loaded
    as empty; the two old saves had been tested on a world with no terrain, buildings or items.

- **Fifth audit: the less-reviewed systems, the game and drawing layer, and the interface on a phone** (two
  readers, each finding first seen failing in a test or in the browser):
  - **Pausing:** a lightning flash faded by game ticks, so when its fire paused the game the map stayed washed
    out under it (it fades over a second of real time now); a long frame (the tab back from the background) ran
    every tick owed before looking at what had happened, so the colony played on past a death or raid that
    should have stopped it; pausing snapped walking colonists back to the last whole tick.
  - **The colony's life:** stories by the fire under way when the game was saved were lost (now counted as told,
    as a concert is); a teacher good at one thing only taught their second best skill, at nothing, every other
    hour; an envoy standing in a doorway that was locked (or walled over) stayed shut in it until answered;
    traders and envoys who'd said their goodbyes stood about for up to three hours first, and no new caravan
    could come while they did.
  - **On a phone:** the weather chip (a heat wave, a storm) took a row of the top bar to itself.
  - **Checked and sound:** no listeners, scene objects or textures left behind over three new colonies; the
    map's sharpness and pixel density keep the zoom and the clicks right; settings apply when changed; 60
    random trades created or lost nothing; power and pens never go negative; every colonist field is saved.
  - **And what was left as found, since fixed:** the watch on the screen's pixel density asked for the exact
    figure, which a browser rounding a fractional density (1.1 at 110%) differently would never match, so never
    say when it changed (it's a narrow range now); at an interface size other than Normal the interface was as
    tall as the page with a phone's address bar hidden, so the build bar could sit under the bar (it's the
    height under it now); the keys followed the letter typed, so on a Russian or Greek keyboard WASD didn't pan
    and no tool letter worked (a key that isn't a Latin letter counts as the one in its place on an English
    keyboard); on a Mac a pan key held as Cmd went down panned on (letting go of Cmd lets go of every key); and
    goods sold to traders joined their wares as new, so a worn tunic or a spoiling meal came back good as new
    (only what was as good as new joins them; the rest goes in their packs).

- **Fourth audit: saving and loading, the less-reviewed systems, and the interface** (three readers, each
  finding first seen failing; a field-by-field save/load comparison every 3 hours over 20–40 days, eleven
  ten-year runs checked hourly for broken ties, caravans and births, and 100 scripted players over 30 days in
  every land: no crashes or broken rules):
  - **Saves:** another tab holding the database open blocked its upgrade and every save, load and Quit to title
    waited forever; one failed open broke saving until a reload. Both now give up with a reason and try again
    next time, and a connection a newer tab needs is let go. A concert under way when the game was saved
    vanished (not counted for the goal or the ending); it now counts as given. A slot's summary said "0
    colonists" while everyone was away on a trip; deleting a slot takes its summary in the same step.
  - **The colony's life:** illness events named colonists who were still immune and caught nothing (and spent
    the threat's turn doing it); a widow carried the old marriage's rough patch into a new one, which could end
    on its first bad morning; several couples could start expecting the same morning past the family room; a
    raid over in under ten hours shortened the breather before the next threat.
  - **The interface:** closing the pause menu (and other dialogs with a button that takes the focus) lost
    keyboard focus; Resume left a game paused before the menu opened still paused; the pause banner showed
    over the ending; a long numeric seed became 1.2e+23, which didn't give the map back; "1 more alerts", "1
    colonists", "1 days of truce left" and the like.
  - **And what was left as found, since fixed:** a patient on bed rest was put to sleep by a load, woke rested
    and went straight back to bed rest; someone mid-meal put it in storage after a load and walked back for it;
    guests at a gathering lost their place on a load and could take up work before being called back (left
    from the audit before); a leader away on a trip still lifted or soured everyone's mood (the Village screen
    now says they're away).
- **Code audit of the simulation, the world's dealings and game flow** (three readers, each confirming with a
  test; 100 scripted players for 30 days before and after, no problems seen):
  - **Endings written down wrong:** a colony wiped out by a raid was recorded as having repelled it (21 of 30
    overrun colonies in a 40-seed sample: the first raiders to find nobody standing walked off, which looked
    like their nerve breaking); a siege bought off with tribute counted as seen off; a pack that left everyone
    down was "dealt with". Each now says what happened.
  - **The ship:** a second ship couldn't be boarded once its dialog was closed (there's a Ship button on the top
    bar while it waits), a game loaded with it waiting didn't show the choice, and a ship nobody answered set
    the beacon transmitting again at once, raiders and all.
  - **The downed:** rescuers pass a nearer bed for a free hospital bed, lift someone who collapsed indoors off
    the floor, and a drafted doctor no longer keeps a downed colonist from crawling to shelter.
  - **Smaller:** a maddened pack whose nearest colonist is in a pen goes for someone it can reach; fighters
    sent against a siege arrive as it attacks; iron, ore, bricks and clay don't burn; someone away is widowed
    too; two colonists can't share a bed; forbidding a stack turns back whoever was fetching it; Q and "Stand
    down all" cover the selected colonist who can't be drafted and the drafted one who has collapsed; a dialog
    doesn't close when a slider is dragged out of it.
  - **Left as found:** guests at a party who pick up work after a load aren't called back (fixed in the fourth
    audit).
- **Map generation audited** (576 maps: every land, layout and size, 12 seeds each):
  - **Poor landings:** the colony landed on the dry tile nearest the middle, which could be wedged between rock
    and a river (7 open tiles within 6 of it, on a Tiny tundra river) or on the water's edge (70 of 576). A
    landing without room to build or with water within two tiles now moves to the best spot nearby (on an
    island map, still on the island): every landing has at least 80 open tiles round it, none is wet, and the
    furthest is 14 tiles from the middle.
  - **Big maps were speckled:** lakes, hills and woods kept a Tiny map's size, so a Large map was a scatter of
    small blobs. From Medium up they grow with the map (more slowly than it).
  - **The island's lake was a perfect ring:** its shores now bend broadly; the shallows bend with them, so the
    fords still meet them. Every colony in the sample can walk off its map. (This applies at every size, so
    Tiny and Small island maps changed too: their islands are a little larger on average, about 440 tiles of
    land on Tiny from 380.)
  - **The colony's provider chased game past the fishing spots:** a catch is surer than a chase, so the
    provider fishes first and hunts only without a spot. Island hunger fell by half or more (Tiny desert
    islands 10,600 colonist-hours to 4,200; Tiny tundra islands 7,700 to 2,400).
  - Generation takes under 100 ms on a Large map.
- **Every land and layout audited:** a 48-day balance sweep of all 24 lands × layouts at Tiny and Medium, and
  the maps looked at whole. What it found, and what changed:
  - **Tundra colonies froze, then fried:** no leather meant no parkas, and colonists met −12°C in tunics, or in
    nothing once those wore out (Medium tundra islands: 35 of 70 alive, 31 dead of cold). Tundra colonists now
    land in parkas with a tunic each for the summer, and newcomers come dressed for the season. The tundra's
    summers peaked at 28°C, and a heat wave on top killed parka-wearers by heatstroke: its climate is now
    cooler and steadier (about 2–22°C in summer, −12–8°C in winter), with no heat waves. Medium tundra islands
    now keep 56 of 63; tundra valleys and rivers lose nobody to cold or heat.
  - **Nobody fished while starving:** hunting comes late in the work order, so an island colony starved beside
    its lake. Once there's a roof over everyone and food is under a day and a half, the best hunter (two in a
    colony of seven or more) goes for food first. (Sending everyone made things worse: nothing got built.)
  - **Big maps looked like small ones:** the river kept the same width and three fords at 192 tiles, and the
    island grew with the map. On Medium and up the river is broader with a ford about every 48 tiles, and
    the lake grows more slowly, so the island stays a tight spot.
  - **The lands all looked alike:** each has its own grass now: pale and lichened on the tundra, dry in the
    desert, deep green in the forest.
- **The desert's wood ran out:** a desert colony that didn't plant a grove could burn the last of its wood and
  freeze in a later winter. Dry scrub now grows on a twentieth of the desert's open sand: it gives 5 wood when
  cut and spreads back slowly, like the trees. Three five-year desert colonies kept 180–1,200 wood throughout
  and nobody froze.
- **Elders' only care was meals:** a doctor with herbal medicine to spare (more than three doses) now eases an
  aching elder, and the aches hurt less than half as much for three days.
- **Elders gave nothing back:** some evenings an elder tells the old stories by a lit fire; whoever's free
  gathers round, both feel better for it, and children and teens listening learn something of the teller's
  best skill.

- **The last research waited on materials:** research counted only what was in a stockpile, so a colony whose
  stockpiles were full sat short of iron with 93 of it by the smelter. It now counts and takes materials
  lying anywhere a colonist can reach (not forbidden), storage first; the Research screen says so. The test
  colony (`craft`) learns 42 of 44 by year 4 (from 37), with nothing held back; the harness also lays in what
  research is waiting on. (`STOCKS=1` prints a colony's workshop stocks and bills.)
- **No hay for the pens:** a grain harvest leaves 8 hay with its 12 grain, and troughs take hay first. While
  the colony's own food is short a trough gets hay or nothing (it used to get nothing at all).
- **Drawing zoomed right out on a slow machine:** far out, the features are drawn by the GPU from a copy of
  the layer, updated at most once a second. With 4× CPU throttling the whole map takes 7 ms a frame on
  Medium (from 14.6) and 10 ms on Large (from 27).
- **Large maps were lightly tested:** a ten-year run on two seeds (17 of 22 and 19 of 20 alive; deaths from old
  age, grey flu and shaking sickness) and the 100-player playtest on Large (no crashes or broken rules; the
  five colonies lost were the self-wrecking personas).
- **Map size changed the game more than the room:** see docs/MAP_SCALING.md. Raiders reached a Tiny colony in
  minutes, so on small maps they gather at the edge until there's 1.5 hours' warning, and the warning says
  when; allies arrive with the raid; traders stay their full time; a far pile of goods suggests a stockpile.
- **The browser tests ran only here:** they now run on GitHub with every push to main, and pass.

- **Research ran out by the third year:** nine late projects (steelmaking, glassmaking, double glazing,
  reinforced walls, barbed traps, antiseptics, plant breeding, prosthetics, precision tools), each needing a
  building and materials, and the beacon now needs engineering. The Research screen and an alert say what a
  project is waiting on.
- **Goals stopped by year 4:** an eighth phase, Mastery (a winter harvest, steel, a masterwork craft, a thief
  caught, a raid seen off with nobody down, 60,000 wealth, all research), ending with ten years.
- **Silver piled up:** expedition supplies and trading purses, settlers bought from the Meadow Kin, and hired
  fighters; a fuller silver stack (2,500 a tile) so the harness's silver is in the stores where it can be spent.
  Year-10 silver is about 600–1,400 (from 6,100–9,500). Commissions from neighbours pay in goods, and ransoms
  bring silver in.
- **Nothing answered a rich colony:** raids gain up to 4 raiders above 15k, thieves come more often the richer
  the colony, and traders visit more often.
- **Harsh raids were lost whatever the colony did:** raids are capped at a fair fight against the colony's able
  fighters. Share of raids that overran the whole colony, 72 days, 12 seeds:

  | Days  | Harsh, in the open (before) | Harsh, in the open | Harsh, from sandbags (before) | Harsh, from sandbags | Standard, in the open |
  | ----- | --------------------------- | ------------------ | ----------------------------- | -------------------- | --------------------- |
  | 13–24 | 60%                         | 52%                | 60%                           | 36%                  | 5%                    |
  | 25–36 | 96%                         | 54%                | 43%                           | 8%                   | 19%                   |
  | 37–72 | 87–97%                      | 30–48%             | 59–69%                        | 4–23%                | 25–43%                |

- **Downed raiders were left to die:** the harness builds a prisoner bed for each raider marked for capture and
  puts a warden on it: 90 of 114 who fell wounded were taken prisoner in twelve 48-day colonies (from 9 of 147).
- **Raids were the same every time:** sappers dig through rock; thieves rob the stores and run; while the beacon
  transmits a third of each raid goes straight for it; vermin spoil food left on the floor, mostly in winter.
  (The named great beast, sieges and breaches from deep shafts were already in.)
- **Disease was toothless:** the grey flu (winter, catching, can kill) and the shaking sickness (rare, passes by
  touch, deadly untended); every illness weighs harder on the old. Ten-year runs now see 1–2 deaths from disease.
- **Mood sat high late:** grief that lasts weeks and returns on anniversaries; a leader the colony expects more
  of each year; the leader and elders expect rooms of their own; ageing pains.
- **Hostile factions had no goodwill:** releasing and ransoming soften them, starving their people hardens
  them, and a soft enough faction takes a truce (18 days without their raids). Raid pressure follows goodwill.
- **Goodwill with the Meadow Kin was pinned at 100:** a rival friendly faction (the Hollowstone Clans), quarrels
  where backing one costs the other, alliances with obligations and a price for refusing, and cooling above 75.
  End-of-run Meadow Kin goodwill across eight 96-day colonies: 50–99 (from 67–100, four at 100).
- **Nothing happened off the map:** expeditions to the neighbours (trade) or the ruins (salvage), gone 3–5
  days, back with goods, sometimes a recruit, sometimes hurt.
- **No fights, arguments or divorces:** arguments (5–20 a year), fistfights between rivals (0–4 a year, broken up),
  and separations for a marriage that stays sour.
- **Children only learned by watching:** lessons at a lesson board, play between children, and childhood
  memories that leave a thought and sometimes a trait when they come of age.
- **Elders only slowed down:** ailments (stiff joints, a sore back, failing eyes, frailty), meals brought to the
  frail, and retirement.
- **The kin check covered two generations:** kinship now follows the whole family tree (tested with four
  generations).
- **Wildlife was hunted out:** a "Surplus only" hunting policy leaves a breeding pair of each kind (Peaceful keeps
  9–10 wild animals through 48 days, from 2–4), and the Meadow Kin take it badly when the valley is emptied.
- **No husbandry beyond taming:** fences, gates and feeding troughs; tame animals stay in their pen, and fed
  pairs breed in any season (tame animals in harness runs: about 5 a colony, from 0).
- **One biome and one map type:** temperate, tundra, desert and forest lands; a river or a lake around an island.
- **Food was too easy on Peaceful:** Peaceful fields give a fifth less: food at the end of 48 days is 47 days'
  worth (from 65); Standard holds about 37–39.
- **No touch stand-in for right-click on the Work grid:** holding a cell steps it down.
- **Drawing zoomed out was slow:** the ground is a GPU layer, sparse layers draw only their filled tiles, and
  pawn marks no longer redraw their text every frame. With 4× throttling, a phone showing the whole Medium map went
  from 57–62 ms a frame to 14–16 ms.
- **No map bigger than 128×128:** the sizes are now Tiny (64), Small (96), Medium (128, the old Large) and
  a new Large, 192×192, with six colonists and room for fifteen. Over 48 days on six seeds it kept 90 of 90
  colonists (and 31 of 31 over three years on two seeds), with Medium at 73 of 73 in the same harness.
  - **Hunters crossing the map:** on the first Large runs, 11 of 89 colonists died. Hunters went after game
    across the map, were mauled or downed far from help, and froze. Hunters now leave marked game more than
    48 tiles from home (the neighbours' quarry excepted) and give up a chase that runs past 60.
  - **Simulation speed:** goal checks, alerts and crops walked every tree on the map, ice looked at every
    tile each hour, and animals checked every other animal for a hunter. A day-8 colony now runs at about
    40 ms per 1,000 ticks on Large (from 61) and 39 on Medium (from 50), with the same outcomes.
  - **Drawing:** a desktop window draws Large in about 3 ms a frame, or 8 ms with the whole map on screen.
  - An XL map (256×256, seven colonists, room for eighteen) is offered: see docs/XL_MAP.md for the speed, saving,
    drawing and play work it took, and its balance and ten-year runs.
- **Medium maps (128×128, called Large until the 192×192 size came) were hard to read zoomed out:** colonists showed as specks, so far out each gets a ring in their
  colour and raiders a red dot; a map smaller than the window sits in its middle, not against the left edge; and
  on a phone the colonist bar scrolls in one row (with 16 colonists it had wrapped to about 300 px). A 48-day
  Medium balance run across six seeds kept 72 of 72 colonists; a desktop window draws a Medium map in about 2 ms a
  frame at the usual zoom and about 4 ms showing all of it.
- **No browser tests:** a Playwright suite (every screen, save and load, the phone layout, the Work grid's long
  press) runs in CI. Long playtests run weekly in their own workflow.
- **The balance harness played one way:** `craft` (kiln, smelter, bricks, iron, gear) and `diplomat` (tribute,
  policies, requests) modes.
- **Late content in playtests:** the 120-day playtest (players 40–99) found no crashes or broken rules; the
  colonies lost were the self-wrecking personas, apart from two sealed-in huts (the harness now checks the door
  leads out, and the game says when a blueprint or a colonist is cut off).

## Fixed in the recent passes (for reference)

- **Survival:**
  - downed colonists starving;
  - deforestation and the frozen fourth winter;
  - fires before generators;
  - first-night pacing and feedback.
- **Long-run growth:**
  - recruits past the cap;
  - requests, tribute and shaft depth growing without limit.
- **Relationships and ageing:**
  - nobody ageing;
  - opinions never fading;
  - incomplete kinship.
- **Factions:**
  - goodwill pinned at 100 with pointless gifts;
  - tribute doing nothing;
  - trade ignoring condition.
- **Reporting:** the long-run report undercounting deaths and raids.
- **Interface:** history graphs on the Story screen; the colonist overview (the ☰ at the end of the colonist bar);
  phone layout (full-width cards, the goals drawer, tables that scroll with names kept in view).
- **Graphics:**
  - night shading drawn under the bright overlays, and fires lighting the dark;
  - light stopped by walls: a fire lights its own room and the inside of the walls, not the grass outside;
  - fires with flickering flames, embers and smoke;
  - seasonal trees and bushes, gold ripe crops;
  - blueprints for walls and floors told apart;
  - its own art for milk, the freezer and the air conditioner;
  - a stronger heat map, labels hidden when zoomed out, and a name fading while the mouse is over it.
- **Sound:** fights, births, fires and collapses heard; winter quiet with stronger wind.
