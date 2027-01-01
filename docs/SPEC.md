# Mass-Sim-Liturgy: specification

This specification describes what the project does and the rules every change
must keep. It is the reference for new work. Status and next steps are in
[`DEVELOPMENT.md`](DEVELOPMENT.md). The reasons for individual choices are in
[`GAME-DECISIONS.md`](GAME-DECISIONS.md) and [`DECISIONS.md`](DECISIONS.md).

## 1. Purpose and audience

The project is an offline, browser-based teaching aid for the Roman Rite of
the Mass (Ordinary Form, Roman Missal 3rd edition, GIRM). It is for altar
servers, Masters of Ceremonies, sacristans, readers, EMHCs, seminarians,
clergy practising, and curious lay people.

It is illustrative. It is not an approved ceremonial, and it must say so.

## 2. Hard constraints

| # | Constraint |
|---|---|
| C1 | Static HTML web app hosted on GitHub Pages (or any static HTTP server) with no build step, bundler, backend server or account. Core gameplay remains usable offline and from `file://` via classic `<script>` tags, while optional features and on-demand assets (such as real parish 3D models, JSON manifests, or textures) may use `fetch()` and network requests over HTTP/HTTPS with graceful fallback when offline or opened from `file://`. |
| C2 | Third-party code is vendored in `vendor/` (Three.js 0.128 and OrbitControls), and its licences are recorded in `SOURCES.md`. |
| C3 | Liturgical texts stay short and paraphrased. Full ICEL or other copyrighted texts are never reproduced, and anything illustrative is labelled as such. |
| C4 | Rubrical claims cite GIRM, Ceremonial of Bishops or similar paragraph numbers. Points no source settles are logged as "judgement call". |
| C5 | Every product decision is logged in `GAME-DECISIONS.md`, numbered `R<n>`, with the question, choice, alternatives and source. |
| C6 | All three pages keep working: `mass-animation.html`, `mass-3d.html` and `mass-game.html`. Shared scripts must not break the pages that do not use the newer features. |
| C7 | All tests pass in Node 22 with no dependencies. CI (`.github/workflows/checks.yml`) syntax-checks every script and runs every test file. |
| C8 | Sounds are synthesised with WebAudio or are small local files. No streaming. |
| C9 | The game runs on low-spec devices by default ("Detail: Auto"), with headroom for higher detail. Auto uses device hints and selects only Low or Standard, not a measured benchmark. Background congregation budgets are Low 20%, Standard 50%, High 75%, Ultra and above 100%; ministers and the active player are retained. Omitted members cost no drawing or pose updates. People detail follows Detail by default, using Blocks at Low, with a separate optional override. Ultra, Realistic, Cinematic and Lifelike remain opt-in high-cost modes. An optional measured performance check recommends both settings without saving them until explicitly applied; it restores playback, timers and view. |
| C10 | Saved settings survive upgrades. The localStorage keys `massGameSetup`, `massGameScores` and `mass-church-layout-v1` are kept (and `massGameProgress` for the Path), and `SETUP_VERSION` is bumped when defaults change. |

## 3. Architecture

Classic scripts load in this order and share globals:

| File | Responsibility |
|---|---|
| `mass-rite.js` | Canonical baseline rite: `STEPS` (part, title, duration, posture, text, ref, movements, props, acts, smoke, say), roles, start positions, props, interpolation, `rebuildTimeline`. Plan of 1000 × 830 units. |
| `mass-rite-exposition.js` | Exposition of the Blessed Sacrament: steps for the lay-led and Priest forms, registered in `RITES`. |
| `mass-rite-baptism.js` | Baptism of children outside Mass (Priest or Deacon): steps registered in `RITES`. |
| `mass-rite-funeral.js` | Funeral liturgy outside Mass (Priest, or Deacon when no Priest is available; up to two servers): steps registered in `RITES`. |
| `mass-rite-corpus.js` | Corpus Christi procession after Mass (the Mass itself is not depicted), with optional local-custom stations and concluding Benediction/reposition; registered in `RITES`. |
| `mass-scenarios.js` | Rite registry `RITES`; `buildScenario(options)` dispatches on `options.rite` (default Mass) and for Mass reassigns duties for deacon, lector, 0–5 servers, incense and both kinds. Steps keep their original index as `key`. |
| `mass-parishes.js` | Versioned prepared-shell profiles, validation, reversible nave mapping and pure aisle routing. |
| `mass-features.js` | Church-layout editor and presets; server training cues. |
| `mass-walks.js` | How figures cross the floor, in metres: mapped waypoints, ways round the furniture (`walkRoute`), places with room for the body (`standAt`), positions and headings (`walkSpot`, `walkHeading`), the way to Communion, the pace for each length of walk (`paceFor`), and the clock that waits for walkers (`paceClock`). Pure; tested in `mass-walks.test.cjs`. |
| `mass-speech.js`, `audio/` | Browser voices or pre-generated MP3s (`audio/audio-manifest.js`, `audio/index.csv`). |
| `mass-graphics.js` | Detail levels, congregation budgets, device-hint Auto and the pure frame-time performance-check state machine. |
| `mass-people.js` | Deterministic, offline skinned figures, appearance variation, vestments, hand props and five people-quality tiers, including flat cuboids. |
| `mass-materials.js` | Deterministic offline surface textures, physical texture sizing, cached stone/wood/metal finishes and reversible detail changes. |
| `mass-realism.js` | Ultra, Realistic and Cinematic rendering: glow, smoother curves, candlelight, light shafts, the church reflection probe and hand-written post-processing (ambient occlusion, bloom, filmic tone mapping), with fallbacks. |
| `mass-parish-editor.js`, `mass-parish-editor.css` | Maintainer preparation mode, plan/3D route preview, local profile library, draft and full-profile JSON export/import. |
| `parish-intake.js`, `parish-intake.cjs` | Parish source intake: manifest, parish spec, review queue and decision formats; bearing rule; spec-to-profile draft; offline CLI (see `docs/PARISH-INTAKE.md`). |
| `parish-review.html`, `parish-review.js`, `parish-review.css` | Offline bulk reviewer for `parishes/review-index.js`; exports decisions JSON. |
| `parishes/` | Per-parish reference data (sources, derived images, spec, manifest, review). Not loaded by the simulator. |
| `mass-3d.js` | Three.js church, figures, poses, props, cameras, playback, appearance, wall fading, nave seating. Exposes optional hooks (`gameBeforeRender`, `gamePick`, `gameTimeLimit`, `gameCameraTarget`, `gameCameraOverride`). |
| `mass-game-icons.js` | SVG icon set (`GameIcons`). |
| `mass-game-logic.js` | **Pure, Node-testable game rules**: options and presets, roles, decision derivation, choices, scoring, timers, lapses and M.C. detection, sacristan checklists, routes, media cues, search index. |
| `mass-game-audio.js` | WebAudio bells, thurible, cues and backing tracks. |
| `mass-game-view.js` | Camera pad, highlight mode, first person, speaker view. |
| `mass-game-path.js` | The Path map, list and detail panel (`PathView`), progress storage. |
| `mass-game-practice.js`, `mass-game-practice.css` | Practice room shell (`PracticeRoom`): full-screen layout, hub, how-to-play and result cards, records, input and pausing. |
| `mass-game-practice-3d.js` | `PracticeStage`: the isolated 3D stage for the mini-games (camera fitted to the free part of the screen, tappable labels, tweens, figures, furniture and vessel models, disposal). |
| `mass-game-practice-games.js` | `PracticeGames`: ten of the first mini-game scenes and helpers shared by the rest. Pure rounds, scoring and records remain in `mass-game-logic.js`. |
| `mass-game-practice-candles.js` | Mini-game MG11 Light the candles: the five lighters, the match box and the skin drawn over the wax. The handling of each lighter and the wax grid (`practiceWax...`) are in `mass-game-logic.js`. |
| `mass-game-practice-bells.js` | Mini-games with sound: MG14 tower bells, MG16 altar bell, MG09 sound desk. |
| `mass-game-practice-walks.js` | Mini-games about moving: MG07 route, MG17 candle. |
| `mass-game-practice-vesting.js` | MG15 Dress the Priest: the vestments as cloth (`Vestments`), the levels and Design your own. |
| `mass-game-practice-christmas.js` | Mini-games for Christmas: MG18 nativity scene and MG19 Christmas tree, with their own small figures, joined into few meshes (`bake`). |
| `mass-game-quests.js` | Side quests (`SideQuests`): the card before and after Mass, and watching the Priest during it. |
| `mass-game-practice-watch.js` | Mini-game MG20 Watch the Priest, with figures whose joints swing towards goals (`actor`) and eyes that move. |
| `mass-game-practice-palm.js` | Mini-game MG21 Fold a palm cross; the shape of the strip comes from `practicePalmShape`. |
| `mass-game-practice-run.js` | Mini-game MG22 Late for Mass!: a road in pieces that move past the runner, obstacles taken from a pool, and the arrival at church. |
| `mass-game-practice-trivia.js` | MG23 Did you know?: the quiz for one to six players, its clock and its candle stand. The questions are in `PRACTICE_TRIVIA` in `mass-game-logic.js`. |
| `mass-game-practice-party.js`, `mass-game-practice-party.css` | MG24 Parish charades: pages, the big card turned to the long side of the phone, tilt (`deviceorientation`) and wake lock. Cards, tilt rules and score are in `mass-game-logic.js`. |
| `mass-game-practice-clean.js` | Mini-game MG27 Candles and brass: the tools, the shavings, the groove of the saw, and brass whose shine is drawn from a mask of tarnish and polish. It uses `waxSkin` of `mass-game-practice-candles.js`; the wax and brass grids (`practiceTrim...`, `practiceBrass...`) are in `mass-game-logic.js`. |
| `mass-game-practice-linen.js` | Mini-game MG28 Care for the altar linens: the washing corner, the places to pour out the first water, the iron, and a cloth that is laid out again from `practiceLinenPoint` whenever a fold moves. The linens, their folds, the iron and the stains (`PRACTICE_LINENS`, `practiceLinen...`, `practiceIron...`, `practiceStain...`) are in `mass-game-logic.js`. |
| `mass-game-practice-class.js` | Mini-game MG29 Catechism class: benches, blackboard, children and what they say. A touch goes to the child nearest to it on the screen. Lessons, order and score (`PRACTICE_CLASS_LESSONS`, `practiceClass...`) are in `mass-game-logic.js`. |
| `mass-game-practice-thurible.js` | Mini-game MG30 Handle the thurible: two hands with fingers that close (`handModel`), chains laid link by link along a line (`chainModel`), the thurible and the Priest with spoon and boat. Parts, order, heights and score (`PRACTICE_THURIBLE...`, `practiceThurible...`) are in `mass-game-logic.js`. |
| `mass-game-practice-dress.js` | Mini-game MG25 Dress the altar servers: the figures' own alb moved point by point (`warp`), the cincture from `practiceDressCord`, and locks of hair. |
| `mass-game-practice-keys.js` | Mini-game MG26 Open the church: the bunch of keys (in the hand, on its way to the lock and hanging from it), locks, bolts, bars and doors. Keys, locks, levels and score are in `mass-game-logic.js`. |
| `mass-game-ui.js` | Hover tips, search and index card, feedback dialog. |
| `feedback-config.js` | `FEEDBACK_ENDPOINT` (empty means offline fallback). |
| `mass-game.js` | Game controller: setup form, phases, questions, the Missal view, scene extras (sacristy, cupboard, doors). |
| `mass-menu-concepts.js`, `mass-menu-concepts.css` | Card-stack setup, involvement illustrations, challenge settings and seasonal celebration browser. Dashboard, three-step and original layouts remain available; all reuse the real form controls. |

Rule: game rules belong in `mass-game-logic.js` with tests. DOM and Three.js
code belongs in the other files. Any markup that a script looks up at
startup must appear **before** the `<script>` tags in the HTML.

## 4. Game behaviour

### 4.1 Setup

- **Setup layout**: Quick start is the default. Card stacks has grouped roles, illustrated
  involvement choices and collapsed advanced settings. Challenge & assistance
  contains decision frequency, minister lapses, Sacristan opening tasks and
  symbols; sound/camera settings are separate. A seasonal browser and grouped
  native selector expose every existing celebration. Advent and Easter-specific
  rites are labelled unavailable, not substituted with generic Mass presets.
  Special celebration switches are removed from Ministers and shown only in
  their own celebration/custom context. Changing type uses the celebration
  picker. These browsing groups and colour tints are not liturgical ranks,
  calendar restrictions or changes to vestment settings. Dashboard, step-by-step
  and original layouts remain available through Menu layout and `?menu=...`,
  retaining controls, values and storage. Version 8 keeps version 7 saves intact.
- **Quick start** (`?menu=quick`) offers the one-tap starts in `QUICK_STARTS`, then a
  short page for the celebration, role and involvement. It reuses the real form
  controls and the other layouts' drawers. The player's own setup is put by
  during a one-tap game, stays the saved one, and is restored when the menu next opens.
- GIRM and other paragraph numbers are hidden unless **Show sources** is on (option `sources`, off by
  default). `Sources` in `mass-game-ui.js` takes them out of the text shown; the data keeps every `ref`.
- A loading screen covers the page until the last script has run, so the unarranged
  setup form is never seen. It is a wheel of the liturgical year that turns to today,
  drawn by a small inline script (`seasonWheel`) and moved only by CSS transforms, so
  nothing waits for it.
- **Presets**: Weekday Mass, Sunday Mass (four servers, no incense), Sunday
  Mass with incense (default), Solemnity, Mass with the Bishop (mitre- and
  crozier-bearers in vimps; also a "Bishop presides" option) and Confirmation Mass
  (the Bishop confirms after the Gospel; no Creed; a candidate and sponsor stand for all) and Christmas Mass during the Night (the Christmas Proclamation before Mass, all genuflect at the Incarnation, the crib in the nave blessed at the universal prayer) and Candlemas (candles blessed at the back of the church, a procession with lighted candles, no Penitential Act) and Ash Wednesday (the ashes blessed and given after the Homily, no Penitential Act, Gloria or Alleluia) and Sunday Mass with Baptism (the children received at the door, baptized at the font after the Homily, no Penitential Act or Creed) and the Funeral Mass (the body received at the door with holy water and the white pall, violet, no Penitential Act, Gloria or Creed, the final commendation with incense and the Song of Farewell instead of the blessing; not on the days when GIRM 380 forbids it). Outside Mass: Baptism of Children (Priest or Deacon, one server), the Funeral Liturgy outside Mass (Priest or Deacon, up to two servers; incense with two), Adoration
  (lay-led, no blessing), Exposition and Benediction (Priest or Deacon, in
  white cope, with the humeral veil for the blessing), and the Corpus Christi
  procession after Mass (Priest carrying the Blessed Sacrament; optional
  canopy, lights and prayer stations labelled as local custom). Editing any
  option shows "Custom". Roles a rite does not have are refused with a message.
- **Roles**:
  - Priest, Deacon and Server (book, bell and vessels)
  - Cross-bearer, Candle-bearer and Thurifer
  - Mitre-bearer and Crozier-bearer (Mass with the Bishop only)
  - Lector 1 and 2
  - Usher, EMHC, Master of Ceremonies, Sacristan and Screen operator
  - Congregation

  If the chosen options do not suit the role, the options are adjusted and
  the change is stated.
- **Involvement** (formerly "Level"; the stored value is still `level`):
  - Watch: no questions.
  - Guided: the single right answer is shown.
  - Choice: pick one of a few answers, with two tries.
  - Timed: as Choice, with a countdown that grows after timeouts.
  - Expert: click the place, the person or the passage in the book yourself.
- **Options**:
  - Ministers and readers: deacon, lector, readers 1–2, servers 0–5,
    lector processions, EMHC, collection.
  - Rites: Gloria, Creed, second reading, Penitential Act form or sprinkling,
    sung or said, Eucharistic Prayer I–IV, Solemn Blessing, gifts procession.
  - Incense and Communion: incense, both kinds, reserved hosts, Deacon
    distributes.
  - Bells: start, epiclesis and elevations, sacristy bell.
  - Other: minister lapses, open-church training, projector.
  - Corpus Christi: canopy, processional lights and prayer stations are
    independently optional local customs; insufficient server teams disable
    options that need more ministers.
- **The Path** (`mass-game-path.js`, rules in `mass-game-logic.js`): a map
  of celebrations (`CELEBRATIONS`) in order of precedence, with branches for
  Eucharistic worship outside Mass, the seasons and the Bishop, converging on
  the Triduum. On phones it is a list. Progression is soft: everything stays
  playable and the Path only recommends an order.
  - A finished game is credited to the celebration whose preset matches the
    final options (`presetForOptions`), or else to the chosen preset. Custom
    games are not credited.
  - Stars per role, best kept: 1 for completion, 2 at 70% or more, and 3 at
    90% or more in Choice, Timed or Expert. Watch and Guided earn 1 star.
    Existing stored marks retain their corresponding 1, 2 or 3 stars.
  - Seniority (`SENIORITY_RANKS`): Aspirant, Server, Senior Server, Head
    Server, Master of Ceremonies, Master of Ceremonies of the Triduum. A rank
    needs each listed celebration completed in any role or involvement,
    without a passing score. Recommendations also advance on completion.
  - Celebrations without a preset show "In preparation".
  - Progress is stored in localStorage key `massGameProgress` (versioned).
- **Church and appearance**:
  - Layout preset, nave seating, crucifix and processional-cross position,
    tabernacle position and mounting, altar size.
  - Sanctuary shape: open to the full width, or a chancel arch with side walls
    whose front corners open to the nave and sacristy route.
  - Sanctuary lamp: hanging, wall bracket (nearest wall, clear of doorways),
    floor stand or on the tabernacle mounting; brass, ornate, modern glass or
    lantern style, with Auto choosing one per game. It follows the tabernacle
    unless placed with the layout editor. It is unlit when the tabernacle is
    empty (the Evening Mass of the Lord's Supper and Good Friday).
  - Windows, floor, vestment colour (defaults to the celebration's own
    colour, else the season of the coming Sunday, or of today at a weekday Mass) and server robes.
  - Parish preparation: a named profile separates church layout from the
    celebration. The initial template has a fixed rectangular shell, one
    sanctuary level and a right-hand sacristy. It supports six furniture
    groups, bounded pew-block deformation, door leaves within prepared openings,
    bounded aisle waypoints, colours and an optional simple exterior shell.
    It does not model arbitrary buildings or guarantee collision-free sanctuary
    choreography. No real parish survey or photographic assets are included.
  - Maintainers edit a working copy, preview, save a draft, export/import full
    versioned JSON, and explicitly apply locally. Cancel restores the previous
    scene. Applied profiles form a local library; selecting a different church
    retains the others. Profiles override legacy furniture/seating controls
    while selected, not the Mass rules. Church changes are blocked during an
    unfinished game. Existing saved settings are retained.
  - New storage keys: `mass-parish-profile-v1`, `mass-parish-library-v1`,
    `mass-parish-draft-v1`. File imports are limited to 64 KB and strictly
    validated before use. Stable church and object IDs and content revisions
    reserve a future reviewed-patch workflow; patch processing and online
    submission are not implemented.

### 4.2 Phases

Optional **Practice room** opens through a **Mini-games** button at the top
of every setup layout and in the simulator header, without submitting setup
or rebuilding the celebration. Playback, answer time and pending game delays
pause and the music stops; closing restores the prior setup visibility, camera,
playback state and music.

All twenty-eight games are played on the whole screen, all but MG24 in 3D. On every screen size:

- the choices as large buttons (54 px high, or 44 px on a sideways phone) at the bottom
  or, on a sideways phone, at the right, with the question or instruction right above them
  (at the top only in MG14 and MG22, which have nothing to choose from during play);
- the camera fits the action into the space those leave free, so nothing needed
  for play is ever covered by a panel;
- no instructions before play: a card opens first only to ask what shapes the round,
  a game with a clock waits for the first tap, and how to play (at most three steps)
  is behind **?**, which pauses the game;
- every game in `PRACTICE_GAMES` has a link, `mass-game.html#mg21-fold-a-palm-cross`, that opens
  it on a first visit too. Only the number is read, so a link survives a new name; an unknown
  number opens the list of games. The share buttons and the address bar (while a game is
  open, except in a side quest) give this link; closing leads to the ordinary start menu;
- each scene has named, focusable labels, so touch, mouse, keyboard and screen
  readers all use the same places. A button that is held can also be held with
  Space or Enter, and a screen reader's click switches it on and off. Opening the
  card lets go of whatever is held.

MG01 uses the simulator's own church and camera; the others use an isolated
scene, during which the simulator's frame is skipped (`PracticeRoom.takeover`).
In MG02 the cupboard, for what is not needed today, is a place with a label like all the
others, never a button of its own. An object is dragged to a place, or the place is tapped,
and a swipe aside puts it into the cupboard.
MG02 and MG03 support only four labelled ordinary Mass arrangements, not special
rites or a Bishop; cross and candles are one shared rank. MG06 inspects six
before-Mass scenes, two of them correct. Its supported set is Lectionary/ambo,
Missal/chair, chalice/credence and white altar cloth. Correct Book of the Gospels
placement on the altar is permitted. Every object shows its name on hover, or at the
first tap of a finger. Choosing the misplaced object, where it stands
or the place left empty all count as finding the fault. Explanations cite GIRM
117-118 and 306. This is a fixed training scene, not a saved parish inspection.
MG08 is drag and drop in one training sacristy. Leftover holy water and the water of the
first washing of altar linens go to the garden or the sacrarium (custom; CIC 1171, GIRM
334, Redemptionis Sacramentum 120), never to the sink. A chalice with some of the Precious
Blood left goes only to the Priest (Redemptionis Sacramentum 107).
MG10 is timing: the first tap swings the thurible out, the second pulls it back. Three
swings each for the Gospels, the altar cross and the Easter candle follow GIRM 277; their
order is only for the game. MG11 lights
candles with one of five lighters, in any order, which is not a ritual lighting
order; the melting candle is a joke of the game, and nobody is hurt. MG12 holds a coal in a candle flame until a ring is in the green; it gives no real
times, temperatures or heat advice. MG17 keeps a virtual candle level with the processional cross and
shields it from draughts; a flame that goes out is lit again. No activity is a guide to
real fire handling. In MG10 a late pull says "Hot!" and the hand jumps back; no injury
is shown.
MG14 is a rhythm game on four bell ropes with six tunes; the 3-3-3-9 Angelus is
presented as a custom. MG16 rings at the epiclesis and at the showing of the Host
and the chalice, and says that the Missal leaves this to local custom (GIRM 150).
MG16 speaks the words with the recorded voice while the sound is on, and waits for them to end.
MG15 follows GIRM 336-338, 340, 344 and 346. Vestments are dragged onto the Priest, or
chosen: a mouse shows a name on hover and a click chooses; a finger shows the name with
the first tap and chooses with the second. Level 2 adds making each one straight, and
levels 3 to 5 the colour of four, six and nine days. Every style of alb and chasuble is accepted, because the
GIRM names none. Design your own is not scored and records no stars. Rose is optional on
its two Sundays, and violet is the answer for the Dead with other permitted colours
mentioned. MG07 uses one
training church, not the chosen parish. MG09 is a simplified desk of three faders;
its time shows as a clock beside the question, never on the desk. When a needed fader
stays down, those who wait for it look round and later wave; this costs no points.
MG05 is a book that turns by swipe, drag, wheel, keys or buttons, with a cover at each end
and a cross page only where a part begins.
MG13 follows GIRM 73, 79, 83, 139-142, 145-146, 150-151, 155, 157 and 274 in three parts:
preparing the gifts, the consecration, and breaking the Host up to "Behold the Lamb of
God". Nothing is ever scattered near the Host or the chalice. The halves held together, and
the side on which things wait, are named as custom.
MG18 follows *Admirabile signum* 2-9: the Child Jesus is kept back until Christmas and
the Wise Men until the Epiphany, and the card says that the timing is a custom. The
visitors and the free arrangement at the end are not scored. MG19 asks six of fourteen
Bible signs in the order of the Bible, or none in **Just decorate**. Three points are for
decorating all round (three heights, four sides) and one for the gift for the poor
(Directory on Popular Piety 109). Taste is never judged: things only keep clear of each
other. Both games can be played by dragging, by tapping, or with buttons and keys alone.
MG20 shows the Priest from the side through twelve moments of the Mass. Six signs (seven
at full speed) ask for the server, the book, the light or the sound; each begins with a
look at the player, which no gesture of the Mass does. An unseen sign is repeated once,
more clearly, and then missed: the Mass waits. Three points a sign: two for seeing it the
first time (one for the second), one for the right help. Each needless "He needs me" adds
a point to the total. He gives no signs during the Collect, the Eucharistic Prayer or the
Blessing, and the consecration is not shown. The how-to card says the signs are not rules.
Except in No timing, a bar counts down through each moment. It runs on during a sign, and a
moment that could have a sign is as long as one that has, so the bar gives nothing away.
A failed light darkens the whole church until it is put right, and a faulty microphone hums
until then; every sound has something to see beside it. A new round is as unlike the last
one as can be: other needs at other moments.
MG21 has twelve steps. The strip is a line of cylinder bends (`practicePalmFolds`): each point is
carried by all folds before it, so the leaf keeps its length and one step begins where the last
ended. Four folds are placed by the player (two points each), one point is for winding 2½ times,
one for why a blessed palm is kept (Directory on Popular Piety 139), and with hints off one for
each move chosen rightly at the first try. There is no timer.
MG22 is a run of 28 obstacles in three lanes. Low things (green plate, arrow sign) can be
jumped or passed, tall ones (red plate, cross sign) only passed, and no row is ever closed.
Running into anything ends the run; swerving into the side of something already beside the
runner is only a brush. The pace rises by half on the way, and each round after an arrival
begins 14% quicker, up to round 8. Nothing ever waits for the player, and the wish for reduced
motion changes nothing here. One point for each row passed and four for arriving. The light
bulb switches the signs; the plates always show. The jokes are about oversleeping and the
road, never about the Mass; at the church the runner slows to a walk.
MG23 asks ten questions alone, five each for two to four players and four each for five
or six. Questions already seen on the device (`massTriviaSeen`) come back only when the
others have run out. Alone, a hint is free. Together, a right answer earns two points, or
one with a hint, and the result is a scoreboard (`result.board`): no stars are recorded,
because they belong to one player. The 30-second clock starts after a tap, stops while the
answer is explained, and can be switched off. Each question keeps its source (`ref`), shown only with
"Show sources" (PR #46).
MG25 gives a point for each server looked over well, one for calling the group ready only when it is, for each measure that is right without
going past it (level tassels, straight alb, cincture at the waist, snug, knot at the side, length of the hem)
and, with hints off, for each step of tying chosen at the first try. The hem waits for the
cincture, and everything waits for the alb.
MG26 gives one point at the gate (first try), two each for the sacristy and church keys (one at
the second try) and one for pulling the big doors only when nothing holds them any more. The toilet
in time can make up for one missed point and never costs one. Exactly one key on the bunch matches
what a lock shows. What each level brings is in `practiceKeysLevel`, and its
name in `PRACTICE_LEVELS`.
MG27 gives four points for each candle and each candlestick. A piece broken out of cold wax, a dent
in wax that is too soft, a new drip from burning too long and a smear from a black cloth each
cost one; the first is free. There is no timer, but warm wax slowly cools again.
MG28 gives a point for each linen that is sorted right at the first try, two for the place of the
first water, one for each linen without a scorch mark, and up to three for each folded linen: the
side that is up, the order of the edges, and the size of the parts (one miss is free). No timer.
MG29 gives two points for each round; every mistake and every "Show me again" in it costs one. A mistake
keeps the player's place; after a second one for the same child the right name lights up. The player may
begin as soon as the last child stands up. A finished lesson makes way for the next of its level. Each round
is a fifth quicker than the one before (`practiceClassSpeed`). No timer,
but the class waits for the first tap.
MG30 gives two points for each of its eleven steps; every wrong part, hot touch, spilled spoonful, dropped
lid, wrong grip and wild swing in a step costs one of them. Waiting at a wrong height costs nothing as long
as no incense is on its way. No timer.
MG09-MG12, MG14, MG16, MG17 and MG20 have Easy (default), Full speed and No timing modes;
the pace does not cap stars. Games add no animation loops of their own and pause while a card is open.
Finishing always counts as completion; performance
stars use 70%/90% thresholds independently. Best stars and completion counts
are stored only in versioned `massGamePractice`, never in celebration progress,
scores or setup. Closing practice returns to the same setup/resume state.

1. `setup`
2. `pre`: vest and line up, or, as Sacristan, open the church and set up from
   the cupboard.
3. `mass`: the clock stops at each of the player's duties.
4. `post`: return to the sacristy, or pack away as Sacristan.
5. `summary`: score, a log with references, and the best score saved.

### 4.3 Rules

- Every answer shows its rubric reference.
- After two wrong answers the correct answer is shown in green. Clicking it
  continues, as does the Continue button.
- **Redo previous** rolls back the last decision, including its score.
- The timeline can jump only to the player's next question.
- Speech for a step is held while a question about that step is open.
- Lapses: NPC ministers occasionally miss a duty. The Priest, Deacon or M.C.
  reminds the right person in an optional, skippable side quest.
- Just before the procession and after Mass one mini-game that suits the role is offered on a
  card, with **Play** and **Not now**. Where a role has two, it is the one with fewer stars.
  Afterwards the player is back in the same place. Stars go to the mini-game records only.
- At the First Reading the altar server is asked whether to watch for the Priest's signs. If so,
  the view stays on him and he gives up to three signs before the Preparation of the Altar: go to
  him, the light or the sound. Questions of the Mass come first and take the view back. A sign is
  repeated once. Nothing here changes the score of the Mass.
- No side quests on Good Friday, at funerals, outside Mass or in Watch. **Side quests** in the
  game options turns them all off.
- The role can be switched between questions, and the score is kept.
- Questions can be turned off at any time; the remaining duties are then done
  for the player without points, and count as not answered in the percentage.
- The game waits while the setup sheet covers it, and a countdown runs only
  while the question can be seen.
- Another name for the right gesture is never offered as a wrong answer, and
  where the books leave a choice of posture, each permitted one is accepted.
- The book holds every line the role speaks in the celebration being played.

### 4.4 Interface

- Role card with portrait, Missal view and symbols on answers.
- Hover-to-highlight answers, and hover tooltips after 650 ms.
- Search with categories and an index card.
- Camera pad, highlight mode on by default, and fading of walls that block
  the view. Moving the camera or touching the scene clears the highlight
  fade at once; it returns gradually after 5 seconds without camera or scene
  input. Answering and menus do not clear it.
- Skip button and the S key.
- Anonymous feedback button.

## 5. Acceptance checks for any change

1. `node mass-scenarios.test.cjs`, `node mass-features.test.cjs`,
   `node mass-assets.test.cjs`, `node mass-game.test.cjs`,
   `node mass-corpus.test.cjs` and `node mass-people.test.cjs` all pass.
2. Any new script has a `node --check` line in `checks.yml`, and any new test
   file has a run line.
3. The change has been played through in a real browser via `file://`: no
   console errors, and the new behaviour has been seen working.
4. Decisions are logged, and the README and `SOURCES.md` are updated where
   relevant.
5. CI on the pull request is green.
