# Development guide and resume checklist

Read this first when starting a new session, human or AI. It explains how to
pick up the work, the current status, and the steps each change goes through.
What the product must do is specified in [`SPEC.md`](SPEC.md).

## Start-of-session checklist

- [ ] Read `docs/SPEC.md`, then this file, then the last round in
      `docs/GAME-DECISIONS.md`. The next decision number is in
      [Status](#status).
- [ ] Run `git fetch` and check open PRs (`gh pr list`) and issues
      (`gh issue list`). Merge `origin/main` into your branch if it moved.
- [ ] Run the tests (below) to confirm a green baseline before editing.
- [ ] Note the user's request verbatim. Record any interpretation of an
      ambiguous request as a decision.
- [ ] For liturgical or Catholic questions, consult the Magisterium MCP server
      before relying on a claim; cite its supporting sources and ask the user
      when they do not resolve an ambiguity.

## Per-change checklist

- [ ] Put pure rules in `mass-game-logic.js`, export them through
      `module.exports`, and test them in `mass-game.test.cjs`.
- [ ] For a new script, add its `<script>` tag in the right order and a
      `node --check` line in `.github/workflows/checks.yml`.
- [ ] Put any markup a script needs at startup **before** the script tags.
- [ ] When setup defaults change, bump `SETUP_VERSION` in `mass-game.js` and
      decide how older saves migrate.
- [ ] Run the tests:
      ```
      node mass-scenarios.test.cjs
      node mass-features.test.cjs
      node mass-assets.test.cjs
      node mass-game.test.cjs
      node mass-corpus.test.cjs
      node mass-people.test.cjs
      node mass-walks.test.cjs
      ```
- [ ] Play it through in a real browser via `file://`: no console errors, and
      the new behaviour seen working. Automated checks used puppeteer-core
      with Edge (headless) and screenshots; such harness scripts are not
      committed.
- [ ] Log decisions in `docs/GAME-DECISIONS.md` (`R<n>`: question, choice,
      alternatives, source). Cite GIRM paragraphs through magisterium.com
      links.
- [ ] Make changes on a topic branch and submit them through a pull request.
      Never commit directly to `main`; confirm CI is green on the PR.
- [ ] Update the README ("Play now" for players, the game section for
      details) and `docs/SOURCES.md` if sources changed.
- [ ] When committing on the topic branch, use the trailer
      `Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>`,
      then push and open the pull request.
- [ ] Update [Status](#status) below.

## Conventions and pitfalls

- Files are UTF-8 without BOM, with LF line endings (`.gitattributes`
  normalises them). On Windows, write files with
  `[IO.File]::WriteAllText(path, text, (New-Object Text.UTF8Encoding $false))`.
- Scripts are classic and share globals, so avoid accidental name clashes
  across files.
- `material()` in `mass-3d.js` is cached and shared. Clone a material before
  changing it per mesh.
- `mass-materials.js` applies finishes only to explicitly tagged meshes.
  Pass the optional surface kind to `box`/`cylinder`, or use `finishSurface`.
  Supply a new base material to `finishSurface` when changing a surface colour.
  Do not mutate cached textures or infer a finish from a colour. Texture
  providers run at High and above and should return a cleanup function.
- `mass-realism.js` (Ultra and above) finds light sources by the
  `userData.glow` tag set by `markGlow` in `mass-3d.js`. Call
  `SceneRealism.refresh({probe:true})` after changing the church so lights and
  reflections follow. The render callback returns the share of the church left
  visible (`gameRender` returns 0.38 in highlight mode); labels are drawn after
  post-processing and fade by it.
- Plan coordinates convert to world coordinates with `world([x,y])`
  (SCALE .025; plan x 500 is world 0).
- `world()`, `floorAt()` and `layoutPoint()` map a *place*. Never map the points
  between two places: the layout moves neighbouring zones by different amounts, so
  a figure crossing from one to the next would jump. Use `walkSpot(step, role, u)`
  for a minister and `walkRoute(points)` for any other walk (`mass-walks.js`).
- `standAt()` says where somebody sent to a place really stands. Parish churches squeeze
  the plan but not the furniture, so `world()` may lie inside an ambo or a table there.
- `layoutAt()` is already a place in the chosen layout. Put a fixture there with
  `laidOut()` or `fixtureFloor()`; `world()` would move it a second time.
- New furniture that stands in somebody's way belongs in `walkObstacles()`.
- `paceFor(metres)` is the highest walking speed for a walk of that length, and
  `walkPace` the viewer's choice (`mass-walk-pace-v1`). The playback clock
  (`paceClock`) waits for walkers, so the time of the rite runs slower than the wall clock.
- `mass-3d.css` styles `header span`. Panels placed inside the header must
  reset `color` and `font-size`.
- Audio pipeline: `prepare-audio.cjs`, then `generate-audio.py`, then
  `snapshot-audio.cjs`, which writes `audio/audio-manifest.js` and
  `audio/index.csv`. The README section "Pre-generated AI audio" has the
  details, and `mass-assets.test.cjs` checks the references. It also fails when a
  spoken line of any celebration has no clip: after changing or adding a line,
  run the pipeline again.
- Never reproduce full copyrighted liturgical texts (SPEC C3).
- Don't stop desktop applications you did not start without asking the user.

## Status

The repository is `jddcef/mass-sim-liturgy`, renamed from
`roman-mass-explorer`. GitHub Pages serves `main` at
<https://jddcef.github.io/mass-sim-liturgy/>. Contributions use topic branches
and pull requests; do not commit directly to `main`. Consult the Magisterium MCP
server for liturgical or Catholic questions and clarifications.

**Next decision number: R593.** (R314 is free. R325-R329 were used by each of #44, #45 and #46, and R410-R415 by both #52
and #54, because these were built side by side: name the round as well.)

| Round | PR | Content |
|---|---|---|
| 127 | (this PR) | Mini-game MG30 Handle the thurible (R581-R592): parts, steps and score with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-thurible.js`; a result may name the game that comes next (`then`); a side quest for the thurifer |
| 126 | [#71](https://github.com/jddcef/mass-sim-liturgy/pull/71) | MG25 after trying it (R573-R580): a true girth hitch in `practiceDressCord` with a test that it holds, height and sliding (`practiceDressLevel`), finer cloth round the waist that pinches, coloured cincture and a veil behind, double tap to look closer (`S.zoomAt`), swipe between servers, low instruction and buttons (`slim`) |
| 125 | (this PR) | Churches as they are inside (R567-R570): all 124 GLBs rebuilt from the updated church archive with their own inside walls, floors, carpets, sanctuary windows and backdrops (`interior_details.json` read by `export-adct-parishes.py`, `tex.inside` and `colors` in `parishes-adct.js`), about half of them also corrected outside (towers, roofs, doors, colours); rear and right-hand towers and round and eight-sided caps in `mass-parish-shells.js` |
| 124 | (this PR) | Mini-game MG29 Catechism class (R560-R566, R571, R572): lessons, order and score with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-class.js`; a scene that waits behind "Tap to start" takes its place at once; `p.brisk` lets a figure change its posture quicker |
| 123 | [#68](https://github.com/jddcef/mass-sim-liturgy/pull/68) | After trying #67 (R553-R559): candles out in MG08, wider Roman chasuble, larger preview and the Priest above the wardrobe in MG15, one offering of the bread in MG13, ring and close view of the coal (`Props.ember`) in MG12 |
| 122 | [#67](https://github.com/jddcef/mass-sim-liturgy/pull/67) | The good parts of #56 (R532-R552): MG15 is Dress the Priest in its own file `mass-game-practice-vesting.js` (`practiceVestingRound`, `practiceVestingPick`), MG08 is drag and drop (`practicePackAwayDrop`), MG10 swings out and back (`PRACTICE_SWING`), MG12 holds the coal in a flame, MG13 has the whole altar (`PRACTICE_ALTAR_STEPS`), MG05 is a real book, MG02 and MG06 name things under the finger. The shell gives a game `c.voice`, `c.timer`, `c.chosen`, `wheel` and a result without stars (`finish({free:true})`); seven more recordings |
| 121 | (this PR) | #59 to #65 joined: MG26 uses the shared levels and instruction card; a game opened from the list or by a link starts at level 1 (R441); cards and five buttons fit on a sideways phone |
| 120 | [#65](https://github.com/jddcef/mass-sim-liturgy/pull/65) | Mini-game MG28 Care for the altar linens (R520-R531): linens, folds, iron and stains with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-linen.js`, sounds `linen`, `ironing`, `swish` and `pour`. Contains #63, #62 and #61. R499-R519 are left to #64 and other open changes |
| 110 | [#64](https://github.com/jddcef/mass-sim-liturgy/pull/64) | A link for every mini-game (R510-R514): `practiceLink` and `practiceLinkGame` with tests in `mass-game-logic.js`/`mass-game.test.cjs`, share buttons and `followLink` in `mass-game-practice.js`. A new game in `PRACTICE_GAMES` gets its link by itself |
| 100 | [#63](https://github.com/jddcef/mass-sim-liturgy/pull/63) | Mini-game MG27 Candles and brass (R490-R498): wax and brass grids, scoring and tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-clean.js`; `practiceWax` and `waxSkin` take other grid sizes, and `waxSkin` can show old wax; sounds `shave`, `sawing` and `rub`. Contains #62 and #61 |
| 95 | [#62](https://github.com/jddcef/mass-sim-liturgy/pull/62) | Mini-game MG11 has five lighters and five levels (R470-R480): rules, wax and tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-candles.js`; sounds `flick`, `scrape`, `match`, `snap` and the looping `burner` in `GameAudio`. The old MG11 rules are gone from `practiceHandsOn` |
| 90 | [#60](https://github.com/jddcef/mass-sim-liturgy/pull/60) | Mini-game MG26 Open the church (R460-R466; seven levels in `PRACTICE_LEVELS`): keys, locks, levels and score with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-keys.js`, sounds `keys`, `bolt`, `gateMotor` and `creak` and the class `keys` on the dock |
| 82 | [#59](https://github.com/jddcef/mass-sim-liturgy/pull/59) | Quick start is the menu a new player sees first (R454; called R439 in its own pull request) |
| 81 | [#61](https://github.com/jddcef/mass-sim-liturgy/pull/61) | Further levels in the mini-games, and the question beside the answers (R439-R453): `PRACTICE_LEVELS` and `PRACTICE_TURNS` in `mass-game-logic.js` hold what each level changes, scenes read `c.level`, `c.rules` and `c.met`; `#practiceTask` stands in the dock above the choices; a level button in the top bar; twelve more days for MG15 and three more faults for MG06; the simulator's page no longer grows wider than a 360-pixel phone |
| 80 | [#58](https://github.com/jddcef/mass-sim-liturgy/pull/58) | Quick start: the role, celebration and involvement are changed in the sentence itself, with a Start button beside it (R438) |
| 79 | [#35](https://github.com/jddcef/mass-sim-liturgy/pull/35) | Corrections to the rebuilt models (R434-R437): 35 GLBs and thumbnails from the archive's corrected generator, with a new outline and porch for Betty's Bay (`satellite_traced`); `worldToPlan`/`planToWorld` keep every seat of a wide nave on the main floor; `reseat_crosses` also repairs a cross with nothing below it; the fallback shell builds `front_twin` towers; the audit measures pins from where they are now (`measurePin`). |
| 78 | [#35](https://github.com/jddcef/mass-sim-liturgy/pull/35) | Church models rebuilt from the source generator (R428-R431): 23 GLBs, thumbnails and catalog entries replaced (Cathedral, Constantia, Woodstock, Wynberg Corpus Christi, Bonteheuwel, Delft and others; OSM outlines). `export-adct-parishes.py` seats each cross on its own and reads the archive location from `ADCT_ARCHIVE_ROOT` when set; `worldToPlan` no longer reads a nave wider than its sanctuary as the sacristy; the audit adds `detached-detail` and stops calling hip roofs skewed. The generator changes live in the archive repository (`scripts/v2_full/apply_model_corrections.py`, `v2_archive/model_corrections.json`) |
| 77 | [#35](https://github.com/jddcef/mass-sim-liturgy/pull/35) | Parish model repairs (R425-R427): `export-adct-parishes.py` seats roof crosses on the ridge, and `--reseat-crosses` repairs exported GLBs without the archive (30 GLBs and thumbnails redone); `audit-parish-models.cjs` ignores hung bells, flags pins on another denomination's church and grades GIS outlines as confirmed, unconfirmed or rejected; `parishes/shared-buildings.json` marks parishes without their own church in the church picker; `generate-parish-thumbs.mjs` takes slugs and `BROWSER_PATH`; `parish-audit.test.cjs` fails when the saved audit is out of date |
| 76 | [#57](https://github.com/jddcef/mass-sim-liturgy/pull/57) | On Good Friday somebody carries the Cross, its candles and the vessels for a second station (R420, R421), the Cross is unveiled in three stages and goes to its place at the altar after the adoration (R422-R424); `mass-walks.test.cjs` checks it for every team and layout. |
| 75 | [#55](https://github.com/jddcef/mass-sim-liturgy/pull/55) | #44 to #54 joined. Only needed because they meet: the Priest reaches the altar of repose before he takes the thurible (Holy Thursday), MG25 gives the figures a hold plan with `at`, a side quest whose choice follows from today's Mass opens without its card, and the view glides back after watching the Priest. |
| 74 | [#54](https://github.com/jddcef/mass-sim-liturgy/pull/54) | Mini-game MG25 Dress the altar servers (R410-R415): faults, measures, scoring and the path of the cincture with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-dress.js`. Contains #49 |
| 73 | [#52](https://github.com/jddcef/mass-sim-liturgy/pull/52) | Party game MG24 Parish charades (R410-R416): `mass-game-practice-party.js` and `.css`; cards, tilt rules and score with tests in `mass-game-logic.js`; hub filter "With friends"; `c.finish` accepts `title` and `score` |
| 72 | [#53](https://github.com/jddcef/mass-sim-liturgy/pull/53) | A quiz for one to six players on one phone, MG23 Did you know? (R400-R405): questions, rounds and scoring in `mass-game-logic.js`, scene in the new `mass-game-practice-trivia.js`; `result.board`, `result.title` and `result.score` for the result card, `c.setHints(on)`, hub filter With friends |
| 71 | [#51](https://github.com/jddcef/mass-sim-liturgy/pull/51) | Mini-game MG22 Late for Mass! (R390-R396): rules and tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-run.js`; `bake` is shared through `PracticeGames.tools` |
| 70 | [#50](https://github.com/jddcef/mass-sim-liturgy/pull/50) | Twenty-first mini-game MG21 Fold a palm cross (R382-R387): steps, scoring and the shape of the strip with tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-palm.js`. Contains #47 and #49 |
| 69 | [#49](https://github.com/jddcef/mass-sim-liturgy/pull/49) | Smaller place labels in Build the nativity scene, MG18 (R375): `place small` in `mass-game-practice.css`; mini-games without a question start at once, a light bulb switches hints during play (`hints:true` in a game, R376-R378); games with a clock wait for the first tap (`clock:true` or a choice of pace) and a round arrow starts any game over (R379-R381) |
| 67 | [#47](https://github.com/jddcef/mass-sim-liturgy/pull/47) | Twentieth mini-game MG20 Watch the Priest (R350-R357): rules and tests in `mass-game-logic.js`/`mass-game.test.cjs`, scene in the new `mass-game-practice-watch.js` |
| 68 | [#48](https://github.com/jddcef/mass-sim-liturgy/pull/48) | Side quests (R370-R374): one mini-game offered before and one after Mass, and Watch the Priest inside the Mass for the altar server. Choices and tests in `mass-game-logic.js`/`mass-game.test.cjs`, everything else in the new `mass-game-quests.js`; `PracticeRoom.playQuest` plays one game and returns |
| 64 | [#46](https://github.com/jddcef/mass-sim-liturgy/pull/46) | Quick start menu to try beside the other seven (three one-tap starts, then a three-question page), a loading screen in place of the unarranged setup form, and the menu's star total counted from the Path (R325–R327); the loading screen is a wheel of the liturgical year that stops at today, and the Mini-games button has its own bright look in each menu (R328–R329); in play, a green button for the next step and one slim bar under the church (R360–R361); the sound desk (MG09) picks its slides from small pictures of them (R362); sources hidden unless switched on (R363) |
| 66 | [#44](https://github.com/jddcef/mass-sim-liturgy/pull/44) | The colour of the day (R340–R341): the Priest and Deacon wear the celebration's own colour on Palm Sunday, Ash Wednesday, Holy Thursday, Christmas and Candlemas and at Confirmation, a weekday Mass follows today's season, and the sheet of the day shows the weekdays of Holy Week as Lent |
| 65 | [#44](https://github.com/jddcef/mass-sim-liturgy/pull/44) | Corrections from a full review (R330–R339). Good Friday: silent entrance with nothing carried, Hebrews and Isaiah, either posture at the Solemn Intercessions, the Priest stands with the Cross, hosts from the place of repose under the humeral veil, red vestments. Holy Thursday: the hosts for two days are consecrated at the Mass. Ordinary Mass: the Deacon with the Book omits the reverence, the others genuflect to the tabernacle, the people sit at the Washing of Hands, Eucharistic Prayer I has its own words, reserved hosts are fetched after the Priest's Communion. In play: New game holds the game, countdowns stand still while covered, the book has every line, the sequence mini-game takes quick taps, the M.C. accepts only the right minister, and switching questions off no longer earns three stars |
| 64 | [#44](https://github.com/jddcef/mass-sim-liturgy/pull/44) | Recordings for every spoken line of every celebration (R325–R328): 119 new clips, among them the Deacon's quiet prayer at the pouring of water and wine, Holy Week, Baptism, Confirmation, funerals and Benediction; the candidate, parents and godparents now speak, in voices of their own; captions that only name a chant are no longer treated as words to speak, Latin chants are sung (*Ecce lignum Crucis*) or wait for a sung recording; `prepare-audio.cjs` covers all presets and the rites outside Mass; a test fails when a line has no clip |
| 69 | [#45](https://github.com/jddcef/mass-sim-liturgy/pull/45) | Reduced motion only stops the camera's flights; the Priest's arms take 1.3 s; everybody has a mouth (`PeopleModels.talk`, `moveMouths`) (R347-R349). |
| 67 | [#45](https://github.com/jddcef/mass-sim-liturgy/pull/45) | Hands do the moving (R342-R346): `PeopleModels.reach` takes things up and puts them down, `errandsOf` in `mass-walks.js` walks their bearer to them, the player's own view follows kneeling and sitting, and the highlight fades. R330-R341 are used by #44. |
| 64 | [#45](https://github.com/jddcef/mass-sim-liturgy/pull/45) | Smooth movement (R325-R329): `PeopleModels.settle` and `settleScene` lead over between postures, turns and hands, `glideCamera` between views; walls fade gradually. Speed: figures are rebuilt within a time budget per frame, and highlight mode no longer draws the shadows twice. Leaving Ultra detail in a parish church no longer stops the picture, and an error in one frame cannot end the loop. |
| 63 | [#43](https://github.com/jddcef/mass-sim-liturgy/pull/43) | The thurible goes from hand to hand (R320–R324): with incense a small server team walks to put it down, everybody is within reach when it is handed over, the thurifer keeps clear of the Priest's way round the altar, the procession to the Altar of Repose no longer walks into itself, and the Altar of Repose with the places round it stands on the free side in every layout (`nearRepose`, `REPOSE_PLACES`); Expert mode accepts a click where somebody really stands (`planAt`); `mass-walks.test.cjs` measures every handover in every layout and celebration |
| 62 | [#41](https://github.com/jddcef/mass-sim-liturgy/pull/41) (merged) | Holy Thursday with incense and one to four altar servers no longer stops with an error: the first server also carries the thurible in the transfer of the Blessed Sacrament, and the elevation text gives the Triduum as the reason for the silent bell; tests for 0–5 servers with and without a Deacon (R312–R313) |
| 61 | [#38](https://github.com/jddcef/mass-sim-liturgy/pull/38) | Review of #38 (R305-R311): walks stay inside the walls of the parish churches (`parishWalls`) and go round the coffin (`coffinBox`), the font group and the coffin group keep their real distances (`nearFont`, `nearCoffin`), the coffin follows its bearer (`coffinSpot`), the altar cloth hangs on the smaller altars, breathing and smoke go on while a line is spoken, and the walk test really plays at three times the speed. |
| 60 | [#40](https://github.com/jddcef/mass-sim-liturgy/pull/40) (merged) | Candlemas and Palm Sunday with incense and one to four altar servers: the first server puts the holy water down on the gift table, brings the thurible to the Priest and leads the procession, and puts the thurible down afterwards; without a Deacon the smoke at the Gospel follows the Priest; tests for 0–5 servers with and without a Deacon (R302–R304) |
| 59 | [#38](https://github.com/jddcef/mass-sim-liturgy/pull/38) | Variable walking pace (R300-R301): short moves calm, long walks brisk (`paceFor`), and a Walking choice (Calm, Natural, Brisk) beside the playback speed in both pages; `mass-walks.test.cjs` holds every walk to its own limit. |
| 58 | [#38](https://github.com/jddcef/mass-sim-liturgy/pull/38) | Room at the ambo (R296-R299): a place beside furniture keeps its real distance from it in the parish churches, and a body keeps 25-30 cm clear, so servers no longer stand inside the ambo, altar or credence; five ambos moved clear of a wall; chairs and servers' bench clear of the tabernacle (`parishFit`); the reader in "What comes next?" stands behind the ambo; `mass-walks.test.cjs` checks every standing place in every layout and in all 124 parish churches. |
| 57 | [#38](https://github.com/jddcef/mass-sim-liturgy/pull/38) | Walks without jumps in every layout (R290-R295): new `mass-walks.js` maps only the waypoints and walks between them in metres, round the furniture; the playback clock waits so that nobody goes faster than 2 m/s; the congregation, the objects, the game's own walkers and the parish churches use the same; furniture, lamp and crucifix are no longer moved twice, so the tabernacle stands behind the altar again; new `mass-walks.test.cjs` plays every celebration in every preset at 20 frames a second |
| 56 | [#37](https://github.com/jddcef/mass-sim-liturgy/pull/37) (merged) | Liturgical review fixes: no Good Friday collection, Good Friday Collect with hands extended, altar stripped after the celebration, Good Friday sacristan lists, water-and-wine prayer said by whoever pours, Palm Sunday and Exposition labels, current baptismal renunciation wording, ICEL propers paraphrased; clear message with floor-plan link when 3D cannot start (R283–R289). |
| 55 | [#39](https://github.com/jddcef/mass-sim-liturgy/pull/39) (merged) | Two Christmas mini-games, nineteen in all (R315-R319): MG18 Build the nativity scene and MG19 Decorate the Christmas tree. Rules and tests in `mass-game-logic.js`/`mass-game.test.cjs`; scenes, statues and medals in the new `mass-game-practice-christmas.js`; hub filter "Christmas"; `GameAudio.chime` for the carols |
| 54 | (local) | Six new 3D mini-games, seventeen in all (R276-R282): MG07 Route rehearsal, MG09 Sound desk, MG14 Ring the tower bells, MG15 Colour of the day, MG16 Ring the altar bell, MG17 Carry the candle. Pure rules and tests in `mass-game-logic.js`/`mass-game.test.cjs`; scenes in `mass-game-practice-bells.js` and `mass-game-practice-walks.js`; synthesised bells, organ, draught and squeal in `mass-game-audio.js`; several options per game, multi-touch and a pinned Play button in the shell |
| 53 | [#34](https://github.com/jddcef/mass-sim-liturgy/pull/34) (merged) | Mini-games rebuilt as full-screen 3D games (R271-R275): new shared stage and prop library `mass-game-practice-3d.js` (`PracticeStage`), eleven scenes in `mass-game-practice-games.js` (`PracticeGames`), new shell, hub and cards in `mass-game-practice.js`/`.css`; MG11 breeze steering and MG12 hold-and-release rules, `practiceScenarioBrief`, `practiceTableau` and `practiceSacristyCards` in `mass-game-logic.js` with tests |
| 52 | (local) | Updated v3 VLM church models & shared PBR textures: copied 26 shared seamless textures from `v2_archive/textures_procedural/` to `assets/parishes/textures/`, re-exported 124 updated v3 GLBs with UV coordinates (`27.97 MB`), `tex` profiles (`wall`/`roof`), and v3 architectural flags (`buttresses`, `roseWin`, `apse`, `capeDutch`, `transept`) in `parishes-adct.js` and `manifest.json` (`schemaVersion: 2`), added normal-map support in `mass-gltf-loader.js` + 3-tier runtime `RealParishShells.setTextureQuality()` (`Low` flat / `Standard` diffuse / `High+` diffuse+normal) wired to `applyGraphics()` in `mass-3d.js`, and regenerated all 125 textured WebP thumbnails (`R270`). |
| 51 | (local) | Added 11th Practice Room mini-game **MG13 (*At the altar*)**: pure 7-step preparation & fraction/commingling state machine in `mass-game-logic.js` (`full`, `prep`, `fraction` modes; GIRM 73–74, 83, 139, 141–142, 155), isolated first-person 3D altar + pointer-reactive animated priestly hands, embroidered corporal, Roman Missal, purificator, paten, chalice, and breakable solid `ExtrudeGeometry` Host halves + particle in `Practice3D` (`mass-game-practice-3d.js`), `#practiceHud3d` quick-action strip, prayer ribbon, SVG hub banner, and `↻` / `#practiceDoneBanner` integration in `mass-game-practice.js` / `mass-game-practice.css` (`R269`). |
| 50 | (local) | Mobile UX improvements: defaulted compact/mobile viewports (`<= 900px`) to `guided` via `defaultGameLevel({compact})` in `mass-game-logic.js` and `SETUP_VERSION = 9` migration in `mass-game.js`, replaced the mobile `position:relative` `#decision` rule with a dense, translucent `position:absolute` bottom overlay (`max-height:44%`, 2-column option grid, top-corner camera toggles during `.deciding`), and added `#decisionToggle` (`▾`/`▴`) to minimise/expand the question panel (`R268`). |
| 48 | (local) | Visual Church & Parish thumbnail gallery: generated 125 lightweight `320×200` WebP 3D exterior thumbnails (`generate-parish-thumbs.mjs`, `assets/parishes/thumbs/*.webp`, 420.5 KB total), upgraded `.realParishPicker` in `mass-parish-editor.js` / `mass-parish-editor.css` into a visual gallery with active-church banner, Cutaway/Exterior toggle, deanery filter pills, search, lazy-loaded WebP cards (with SVG fallback), and synced `Quick list & custom .glb`, plus thumbnail preview on Lobby's `CHURCH` chip (`mass-menu-concepts.js`) (`R266`). |
| 47 | (local) | 3D MG12 (*Light the charcoal*) in `Practice3D` (open brass censer bowl, 3 sculpted emissive charcoals, pulse ring & sparks, wheel/click controls), MG11 progressive Easy→Hard candles with 3D hollow wax wells & penalty-free **`✂ Trim wax rim`** boost, MG10 shrinking green 3D approach ring + click-anywhere swings + target pills, unified **`↻`** reset icon + automatic **Finish & Save / Play Again** completion banner, and unique illustrated SVG scene banners + mode pills on Practice Room hub cards without duration labels (`R263–R265`). |
| 46 | (local) | 3D recreation of MG10 (*Swing the thurible*) and MG11 (*Light the candle*) via `Practice3D` (`mass-game-practice-3d.js`): isolated Three.js sanctuary stages with clean GPU disposal, continuous cosine pendulum + 3 interactive glowing sanctuary targets + 3D forward swing/smoke bursts (MG10), 3D Small/Tall/Easter candles + smooth camera glide + pointer-steered 3D taper flame + hold-to-ignite + spark bursts (MG11), with full keyboard and Assisted accessibility (`R261–R262`). |
| 45 | (local) | UI clarity & desktop UX polish: "altar server" terminology and calm "Session log" / "Saved progress" wording; alphabetical parish sorting in `export-adct-parishes.py`, `parishes-adct.js`, `manifest.json`, and `mass-parish-editor.js`; surfaced main-screen Church selector (`#hudChurchBtn`, `'church'` drawer, `#sheetChurchBar`, and top-of-sidebar `#parishTools` in `mass-3d.html`); flex desktop viewport sizing (`mass-game.css`, `mass-3d.css`) removing the vertical scrollbar and bottom clipping; and pointer-draggable, resettable `#decision` question overlay (`R260`). |
| 44 | (local) | Practice Room overhaul & 3 new mini-games: illustrated hub gallery with category filters, mastery bar, step pips, WebAudio cues, and live HUD star sync; visual centre-aisle MG03; 60fps illustrated SVG boards for MG10–MG12; MG01/MG02/MG06 polish; implemented MG04 (*What comes next?*), MG05 (*Book-marker challenge*), and MG08 (*Pack away properly*) using pure `ORIGINAL_STEPS`/`buildBook`/`sacristanPackAway` rules without mutating live celebration state (R257–R259). |
| 43 | (local) | Real Archdiocese of Cape Town 3D parish models: Option C hybrid (`parishes-adct.js` offline procedural polygon shells + lazy HTTP `assets/parishes/glb/<slug>.glb` upgrade via `mass-gltf-loader.js`), 1:1-metre `RealParishSpace` mapping, polygon-clipped pews, adaptive chapel altar scale, dynamic sacristy/doors/Corpus/cameras/shadows, deanery/search picker, Cutaway/Exterior toggle, and 124-parish verification (`mass-parish-models.test.cjs`) (R253–R256). |
|---|---|---|
| 1 | #2 | Playable simulator: roles, four levels, options, lapses, M.C., sacristan, bells and thurible |
| 2–3 | #3 | Watch mode, symbols, varied heights, incensation detail, cross and crucifix placement, outfits, liturgical colours, redo, windows and floor |
| 4 | #4 | Recorded audio in the game, homily place, collection, EMHC, reserved hosts, readers, timeline jump, speed slider |
| 5 | #5 | Role card, side quests, camera pad, speaker view, highlight, first person, sacristan training, audio fixes |
| 6 | #6 | Cupboard models, vestment rail and stand, first-person views, figure eyes |
| 7 | #7 | Presets, role switching, screen operator, monstrance, detail levels, sound icon, cancel New game |
| 8 | #8 | Search and index card, hover tips, feedback, wall fade, nave seating, audio timing, rename |
| docs | #8 | Player-facing README opening, `SPEC.md`, this guide, Copilot instructions |
| 9 | (this PR) | More natural bell synthesis, compact phone layout with fold-away menus |
| 10 | local, not published | Offline stone/marble/wood textures and metal finishes on Standard/High, reversible detail switching, restrained lighting; existing defaults and saved choices retained |
| 11 | local, not published | Repository workflow guidance: changes go through PRs rather than direct commits to `main`; consult the Magisterium MCP for liturgical and Catholic questions |
| 12 | local, not published | The Path and seniority: Involvement rename, Sunday split into with and without incense, a liturgical-year map of celebrations with marks and ranks, roadmap of rites "in preparation" |
| 27 | #21 | Good Friday (Celebration of the Passion of the Lord): silent entrance and prostration before bare altar; Collect without *Oremus*; Passion of St John in parts; ten Solemn Intercessions; Showing and Adoration of the Holy Cross (*Ecce lignum Crucis*); Communion from reserved Sacrament; Prayer over the People; silent departure; no Gloria, Creed, bells, or Eucharistic Prayer (R195–R201) |
| 28 | local, not published | Speaker-perspective look-around via drag and camera pad; continuous collection route joining the offertory presentation while keeping collection away from altar (R202–R203) |
| 29 | #24 (merged) | Corpus Christi outside-Mass procession with outdoor route, optional local-custom canopy/lights/stations, Benediction and reposition (R204) |
| 30 | #25 (merged) | Completion-based milestones and 1-3 performance stars; owner confirms R77 aisle layout and R17 calendar (R205-R207) |
| 31 | #26 (merged) | Persistent mini-game ideas and status backlog, including thurible timing and candle-lighting games (R208) |
| 32 | [#27](https://github.com/jddcef/mass-sim-liturgy/pull/27) (merged) | Practice room MG01-MG03: scene finding, selected cupboard preparation and procession arrangement; separate completion/stars records; standalone explorer compatibility fix (R209-R212) |
| 33 | [#28](https://github.com/jddcef/mass-sim-liturgy/pull/28) (merged) | MG10 abstract thurible rhythm/direction; MG11 symbolic lighter balance/reach ending at Easter Candle; MG12 abstract charcoal glow/pulse puzzle. Standard, Slow and untimed Assisted controls, isolated practice records and completion without score gates. MG04-MG09 remain Idea (R213-R216). |
| 34 | #23 | Three optional start-menu previews: grouped card stacks, dashboard and step-by-step setup; original remains the default at this stage, with shared controls and collapsed advanced settings (R217-R219) |
| 35 | #23 | Card stacks selected as default; illustrated involvement, challenge/assistance grouping, contextual celebration switches and season-tinted celebration browsing (R220-R223) |
| 36 | [#29](https://github.com/jddcef/mass-sim-liturgy/pull/29) (not yet merged) | Visual MG02 cupboard/furnishing preparation board; MG06 illustrated bounded pre-Mass inspection with correct scenes; directly visible Mini-games entry and exact prior-context return (R226-R228). |
| 37 | [#30](https://github.com/jddcef/mass-sim-liturgy/pull/30) (not yet merged) | Ultra, Realistic and Cinematic detail levels: detailed materials, church reflections and glow; candlelight, light shafts and hand-written HDR post-processing; supersampling. Offline, with WebGL 1 and shader fallbacks; Auto unchanged (R229-R234). |
| 38 | [#30](https://github.com/jddcef/mass-sim-liturgy/pull/30) (not yet merged) | Add Simple, Natural, Detailed and Lifelike people tiers with deterministic variation, procedural vestments and hair, skinned figures, hand props and two-bone arm IK; Auto follows graphics Detail while an optional override remains independent. Offline and progressively more expensive (R235-R238). |
| 42 | (this PR) | Reimagined live-3D mobile-game menu layouts (`lobby`, `showcase`, `arcade`) with floating left/right event and bonus cards, compact bottom dock / 5-tab bar, prominent **Start Mass** CTA, focused sub-screen drawers, and runtime layout switcher preserving all selections across all 7 layouts (R250-R252). |
| 41 | (this PR) | Real-time 3D cinematic trailer (`mass-trailer.js`) with *Full Trailer* (14 shots) and two curated reels (*The Order of Mass*, *Through the Liturgical Year*), silent Attract Mode and *Peek at church* on game setup, *Play this celebration*, and independent audio/caption toggles (R246-R249). |
| 40 | (this PR) | Highlight fade cleared by camera/scene input and restored after 5 s idle; sanctuary lamp mountings (hanging, wall bracket, stand, tabernacle), four styles with per-game Auto, placement by the layout editor; optional chancel arch with side walls and open front corners (R242-R245). |
| 39 | [#30](https://github.com/jddcef/mass-sim-liturgy/pull/30) (merged) | Detail-based 20/50/75/100% congregation budgets, no hidden-member animation or scene traversal, Blocks as the cheapest People tier and Low's Auto choice, and a one-click measured recommendation for both settings with exact game-clock/view restoration and explicit apply (R239-R241). |
| merge | #23 | Merge latest main, preserving Corpus Christi, completion milestones and Practice room; integrate Corpus choices into the contextual menu (R224) |
| 26 | #21 | Holy Thursday (Evening Mass of the Lord's Supper): Gloria with bells followed by liturgical silence; Mandatum (washing of the feet); Creed strictly omitted; EP I Roman Canon with proper Communicantes, Hanc igitur, and Qui pridie; no consecration bells; transfer of the Blessed Sacrament to Altar of Repose with humeral veil and Pange Lingua; stripping of the altar (Denudatio altaris) in silence without final blessing or dismissal (R188–R194) |
| 25 | local, not published | Liturgical Season Ribbon & Mini-Breviary sheet (feast rank, Latin vestment colours with GIRM 346 rationales, Ordo Missae and rubrics), and Visual Chime & Thurible Ripples on HUD and 3D floor (R182–R187) |
| 24 | #21 | Palm Sunday: blessing of palms at the back of the church, procession with palm branches, no Penitential Act or Gloria; the Passion read in parts at the ambo without candles or incense; all genuflect at the death of the Lord; Creed is said (R175–R181) |
| 23 | #20 | Funerals: the Funeral Mass (reception of the body at the door with holy water and the white pall, violet, no Gloria or Creed, final commendation with incense and the Song of Farewell, "In paradisum") and the funeral liturgy outside Mass with the Priest or the Deacon; coffin on a bier, paschal candle, holy-water stand; new Path branch "The rites for the dead" (R168–R174) |
| 22 | #18 | Baptism of children within Sunday Mass (reception at the door, rite at the font after the Homily, Solemn Blessing) and outside Mass with the Priest or the Deacon; font, paschal candle, oils, white garment and candle; new Path branch "Christian initiation" (R161–R167) |
| 21 | #17 | Ash Wednesday: no Penitential Act, Gloria, Creed or Alleluia; after the Homily the Priest blesses and sprinkles the ashes and gives them to the faithful, who come forward in a line; the Deacon or a server holds the vessel (R154–R160) |
| 20 | #16 | Candlemas: blessing of candles at the back of the church, procession with lighted candles and the Canticle of Simeon, no Penitential Act, candles out at the Gloria (R147–R153) |
| 19 | #15 | Christmas Mass during the Night: the Christmas Proclamation before Mass, all genuflect at the Incarnation, the crib in the nave blessed at the universal prayer, Christmas solemn blessing; the M.C. rank becomes reachable (R137–R146) |
| 18 | #14 | Confirmation within Mass: candidate and sponsor, presentation, renewal of promises, laying on of hands, anointing with chrism, no Creed, Confirmation blessing (R127–R136) |
| 17 | #13 | Mass with the Bishop: mitre- and crozier-bearers in vimps, mitre and pastoral staff in 3D, homily at the cathedra, pontifical blessing (R119–R126) |
| 16 | #12 | Exposition and Benediction by a Deacon; white cope and humeral veil in 3D (R115–R118) |
| 14 | #10 | Rite registry; lay-led Adoration and Exposition and Benediction with the Priest (R104–R110) |
| 13 | local, not published | Generic prepared-shell parish profiles and maintainer editor: local library/draft, plan and 3D route preview, full-profile JSON export/import, seating/target integration and simple exterior; future user patch workflow reserved |
| 15 | local, not published | Parish source intake: agent runbook, `parishes/` manifest and spec formats, Street View screening, draft profiles, offline bulk reviewer (R111–R114) |

Round 63 was exercised in headless Chromium through `file://` on
`mass-game.html` in Guided mode, with incense and a Deacon: the ordinary Mass as
the altar server with one server (Sign of the Cross to the Collect) and three
(incensing of the gifts and washing of hands), and Holy Thursday as the thurifer
with five servers (transfer of the Blessed Sacrament). Each stop was asked for in
order, the thurible was with the right person each time, and there were no console
errors. Handovers and the group at the Altar of Repose were also checked in
screenshots of `mass-3d.html`, the latter in the standard and mirrored layouts. In
Expert mode, clicks on every place the thurifer is sent to on Holy Thursday were
accepted in the mirrored layout. Not
covered: in the parish churches, where the plan is squeezed, ministers can still
come too close to one another, and in every church the candle-bearers still do at
some other moments, for example after the Gospel.

Round 62 was exercised in headless Chromium through `file://` on
`mass-game.html`: Holy Thursday with incense started from the setup form with
one, three and four altar servers, in Watch mode as the altar server, and played
from the Prayer after Communion to the end. The thurible passed between the
server and the Priest as intended. The run with three servers, started normally
through the preparation before Mass, had no console errors; the other two
skipped that preparation by script, which itself causes one script error.
`mass-3d.html` and `mass-animation.html` also load without errors. After the
server's route in the transfer was changed so that both handovers happen beside
the Priest and the server walks between the cross and the Priest, the transfer was
played again in Guided mode with one and four servers and a Deacon: the server is
asked to go to the Priest, present the thurible, lead to the Altar of Repose and
bring the Priest the thurible there, with no console errors. In the six layouts the
server keeps at least 70 cm from the Priest; in the parish churches, where the plan
is squeezed, ministers can still come closer to one another.

Round 60 was exercised in headless Chromium through `file://` on
`mass-game.html`: Candlemas with a Deacon and three servers, and Palm Sunday
without a Deacon and with one server, both with incense, started from the setup
form in Watch mode as the altar server and played from the preparation before
Mass to the end of the entrance procession; Palm Sunday with four servers and
Candlemas with two were played from the incensing of the altar to the First
Reading. Candlemas with three servers and Palm Sunday with one were also played in Guided
mode with every duty asked, up to the Collect: the server is asked for each stop
in order. There were no console errors. The handover at the gift table was also
checked in screenshots of `mass-3d.html`.

Round 42 was exercised in headless Chrome/Edge via CDP through `file://` on
`mass-game.html` at desktop (`1280x840`) and mobile (`390x844`): default
**Mobile Lobby** live-3D HUD over Attract Mode, left/right Path, Breviary,
Mini-games and Trailer cards, drawers for Role, Celebration, Involvement and
Settings with `Escape` handling, runtime switching across **Hero Stage**,
**Tabbed Hub** (all 5 tabs), **Card stacks**, **Dashboard**, **Step by step**
and **Original menu** with preserved selections, modal layering above HUD, clean
`setupHud` exit/re-entry via Start Mass and `Back to my game`, zero horizontal
overflow, zero console errors and zero external requests, alongside the existing
trailer verification (`verify-trailer.mjs`), all 29 CI syntax checks and all
six Node test suites.

Round 41 was exercised in headless Chrome/Edge via CDP through `file://` on both
`mass-game.html` (1280x840 and 390x844) and `mass-3d.html`. Checks cover
Attract Mode behind the setup sheet, *Peek at church*, *Full Trailer* (14 shots),
*The Order of Mass* (9 shots) and *Through the Liturgical Year* (5 shots) reels,
prop/vestment swaps (crib, mitre, cope, humeral veil, monstrance), caption and
music toggles, *Play this celebration* preset selection, mid-game open/close
with FOV (`45`) restoration, zero console errors and zero external requests.
All 29 CI-listed syntax checks and all six Node test suites pass.

Round 40 was exercised in Edge through `file://`. All four lamp mountings and
styles were rendered on both open and chancel sanctuaries, and screenshots were
inspected. Auto gave different styles for consecutive games. On the game page,
the Highlight fade was cleared by wheel input and the camera pad, returned
gradually after 5 s, and stayed when a question was answered. No console
errors were observed. A scenario test samples about 1.5 million minister walks
against the chancel walls. Moving the lamp in the layout editor changed Lamp
position to Custom and saved it. The editor now accepts a wall-mounted tabernacle
at depth 30–34. Before this fix, a tabernacle placed by the Tabernacle option
blocked every layout save.

Round 39 was exercised in isolated Edge through `file://` at 1280x900 and
390x844 on both 3D pages. Checks cover exact density budgets, detached omitted
roots, zero hidden-member pose calls, retained player, Blocks rendering,
real whole-church measurements even before Mass, unchanged stored choices
until explicit apply, cancellation, hidden-tab/resize cancellation, playback
resume, camera mode/first-person preservation and exclusion of check time from
answers. Screenshots of Blocks and mobile performance controls were inspected.
All six Node suites and the 28 CI-listed syntax checks pass locally on Node
26.7.0; CI executes the same checks on Node 22. No console errors or external
page requests were observed. No physical low-spec device was tested. The check
is a conservative sequence of combinations, not an exhaustive optimizer or a
hardware score; viewport, display frame-rate caps and fixed-until-reload
antialiasing affect results.

Round 38 was exercised in Edge through `file://`: the Natural-tier render shows
varied figures, hair and clothing. Both `mass-3d.html` and `mass-game.html`
load the People API and selectors without console errors or external requests.
Pose tests cover blessings, the Sign of the Cross, raised arms and altar
extensions, checking joint transforms for finite values. All six Node suites,
the 28 CI-listed `node --check` commands and `git diff --check` pass locally on
Node 26.7.0; PR CI also passed on Node 22. No physical
low-spec device was tested.

Round 36 was exercised in a self-closing isolated Edge instance through
`file://` at 1280x900 and 390x844, with 138 browser assertions and no page
errors or external page requests. The checks covered all four setup layouts,
native mouse dragging, keyboard placement/recovery, emulated-touch placement,
all four MG02 arrangements at three stars, board reset/replay, six-scene MG06
completion including correct scenes and incorrect keyboard inspection,
optional hints, low-score completion, best-star retention, reload and explicit
storage-write denial. Existing MG01/MG03 and MG10-MG12 controls/completion,
exact first-person camera restoration, answer-time exclusion, resumable setup,
and pausing/resuming an actually playing Watch Mass were also checked.
Both shared pages loaded without errors. All five Node suites, every
CI-listed syntax check and `git diff --check` pass locally (Node 26); CI uses
Node 22. Screenshots of actual boards, placed objects, correct inspection
scenes and direct-return UI were inspected and retained as session artifacts.
No physical phone, screen reader or low-spec hardware was tested. MG06 does
not assess missed cues or special rites; mobile boards scroll within their
scene area. The existing MG10-MG12 abstractions were not visually overhauled.
MG06 and the MG02 visual upgrade remain unmerged.

Round 33 was exercised in an isolated headless Edge instance through `file://`
at 1280x900 (keyboard) and 390x844 (emulated touch). All three hands-on games
were completed in Assisted mode on both viewports; Standard/Slow marker
animation, manual timing freeze, reset/replay with retained assistance, skips,
early completion, best-star retention, reload, the existing MG01 scene markers,
explicit storage-write failure, all existing save-key isolation and an unfinished
Priest game/camera resume were checked. The animation and standalone 3D pages
also loaded without console errors or external page requests. All five Node
suites and every CI-listed script syntax check pass locally (Node 26); PR CI
uses Node 22. No physical low-spec device, screen-reader software, or real flame
was used; symbolic games are not practical fire-handling instruction.

Round 10 was exercised in Edge through `file://` on all three pages, including
all sanctuary floors, repeated quality switches, layouts, appearance changes,
wall fading, first-person material clones and a complete accelerated Sacristan
Watch run (opening, setup, Mass and pack-away). Browser checks reported no
console errors or external requests; texture/material counts stayed constant
after warming and repeating the quality/floor combinations. This is not a
performance claim for physical low-spec hardware. Simulated low-memory mobile
startup selected Auto/Low and created no surface textures, finish-material
variants or reflection environment. All script syntax checks and all four
Node suites pass on Node 22. No commit, push or PR was requested, so remote CI
has not been run for this change.

Round 12 was exercised in Edge headless through `file://`: the Path opens
from setup and from the summary, "Prepare this celebration" sets the preset,
a credited game updates the mark, the rank strip and the recommendation, Esc
closes the Path, and at 390 px the list replaces the map. No console errors.
All four Node suites pass. Not committed or pushed.

Round 13 keeps the Legacy layout as the initial default and does not change
existing setup, layout, score or Path storage keys. `mass-parishes.js` supplies
pure profile validation, reversible seating coordinates and nave aisle routing;
`mass-parish-editor.js` supplies maintainer authoring on both 3D pages. Profiles
are strict versioned data for the fixed `rectangular-v1` shell, not arbitrary
surveyed churches. `bundled` in `mass-parishes.js` is the maintainer-reviewed
published profile list. New photographic/model assets require separate
preparation and rights review.

File-protocol browser checks in an isolated, self-exiting headless Edge instance
covered draft preview/cancel, furniture and seating mapping, the exterior and
animated route marker, working-copy persistence, full-profile export shape and
import, rejected unsupported/oversize files, explicit storage failures,
multiple-church selection, reload, Low/Standard/High switching, shifted-door
placement, expert picking for a moved ambo, editing guards, phone-width layout
and a complete accelerated Sacristan Watch run including opening and pack-away.
The browser harness advanced the Mass clock through its normal stop limits and
rendered walkers explicitly to avoid virtual-time frame throttling. Expected
validation/storage errors were checked separately; there were no unexpected
console errors or external page requests. All four Node suites and script
syntax checks pass. Direct `file://` startup also passed without a file-access
override; a cold Low startup created no surface textures with the profile shell
enabled. There is no physical low-spec performance claim, and no
real parish has yet been surveyed or recreated. Changes are local and
uncommitted; no push, PR or remote CI run was requested.

Round 15 adds parish source intake (R111–R114). `docs/PARISH-INTAKE.md` is a
runbook for an agent that prepares per-parish folders under `parishes/`, made
up of a source manifest with statuses and reason codes, and a parish spec with
per-value source and confidence. The agent screens Street View images with a
bearing rule and a visual check, and builds a review queue. `parish-intake.cjs`
(using `parish-intake.js`) provides the template, check, aim, draft, index and
apply commands. `parish-review.html` is the offline bulk reviewer. The
`mass-assets` suite covers formats, the bearing rule, draft conversion and a
full CLI round trip in a temporary folder. The reviewer was checked in headless
Edge through `file://` with sample data. It covered the contact sheet,
one-by-one mode, Ctrl+Enter accept with comment, R reject, auto-advance, skip
back to the sheet and saved decisions. All four Node suites pass. No real
parish material has been processed yet. The work is local and uncommitted.

Round 28 adds look-around controls to the temporary speaker-perspective camera
and connects the usher's collection route continuously from the nave to the
offertory presentation. The collection remains off the altar (GIRM 73, 140).
All four Node test suites and edited-script syntax checks pass. A headless Edge
load through `file://` initialized the scene, but interactive camera movement
was not automated. Changes are local and uncommitted.

Round 29 adds Corpus Christi as a playable celebration on the Path. It depicts
the procession after Mass (the Mass itself is not shown); the Priest carries
the Blessed Sacrament, and the celebration concludes with Benediction and
reposition. The route and optional canopy, lights, route incense and prayer
stations are explicitly treated as local custom. See R204 and the Magisterium
sources in `SOURCES.md`. All five Node suites, CI syntax checks and
`git diff --check` pass. The `file://` browser check confirmed the Corpus
preset, after-Mass setup, and 3D procession through the first outdoor station;
the scene rendered without a visible initialization error. Route, incense and
small-team behavior are covered by the Corpus regression tests. Merged in #24.

Round 30 makes every completed named celebration count towards seniority and
recommendations, regardless of score or involvement. Performance is shown as
1-3 stars, with saved marks and best results preserved (R205). The owner
confirmed the current centre-aisle layout and simplified calendar (R206-R207).
All five Node suites, changed-script syntax checks and `git diff --check` pass.
A `file://` browser check confirmed legacy completion credit, seniority,
1/2/3-star map badges, accessible labels and mobile-list completion labels;
the test restored the original saved progress afterwards.

Round 31 records eleven mini-game ideas in [`MINI-GAMES.md`](MINI-GAMES.md),
with stable IDs, status definitions and delivery-reference fields. All are
Idea, not implemented. Includes the user's thurible rhythm/direction timing
game and virtual lighter/match balance-and-reach game ending with the Easter
Candle. Documentation only; no gameplay changes.

Round 34 adds three working menu previews, not a final replacement. Use the
setup's "Try a menu layout" selector or `mass-game.html?menu=stacks`,
`?menu=dashboard` and `?menu=steps`. Original menu remains the default; existing
setup values, storage keys and gameplay defaults are unchanged. All 16 roles
remain available. The grouping terminology was checked through Magisterium;
these are browsing families, not liturgical ranks.

All four Node suites and script syntax checks pass. Isolated Edge checks through
`file://` covered repeated layout switching, retained edited settings, role
groups, advanced customisation, wizard Enter/Next behaviour, Path preparation,
and starting/resuming a game, with no page errors or external requests. The
interactive preview was also inspected visually. At a 390 px iframe viewport,
all three new layouts retain the form values and fit without horizontal form
overflow, including expanded advanced settings. The original menu's existing
phone-width overflow is not changed. No final design has been selected.

Round 35 supersedes the round 34 default: the owner selected Card stacks.
Menu layout is now collapsed; the other layouts remain available for comparison.
Every involvement card has a distinct symbol and explanation. Challenge &
assistance contains decision frequency, lapses, Sacristan opening tasks and
symbols, separate from presentation preferences. Special celebration switches
are shown under This celebration only when relevant to the chosen or customised
celebration; they no longer clutter Ministers for a normal Sunday. The seasonal
browser and native selector share tested metadata covering all 21 presets.
Advent and Easter-specific rites are explicitly unavailable. Browsing colours
and the year grouping were checked through Magisterium; they do not alter rites
or appearance defaults. SETUP_VERSION is 8; the old default migration remains
limited to saves older than version 7, preserving version 7 custom preferences.

All four Node suites and edited-script syntax checks pass. An isolated Edge
`file://` check at 1100 px and 390 px covered all 21 presets, 16 roles, five involvement
icons, version 7 saved preferences, repeated layout switching, expanded settings
without horizontal form overflow, customised Christmas context, seasonal
shortcuts, Path preparation and starting/resuming a Watch game. There were no
page errors or network requests. The involvement and seasonal cards were also
inspected in the interactive preview.

Round 32 implements the first three practice games behind a surgical setup
entry, leaving the setup redesign in #23 alone. Five Node suites, including
new practice rules/records regressions, pass. Repeated isolated headless Edge
checks through `file://` exercised desktop and 390px touch layouts, all four
supported preparation/procession arrangements, five-target scene rounds,
replay, independent record persistence, explicit storage denial, and resuming
and restarting an existing celebration after practice. No unexpected console
errors or external page requests occurred in the completed acceptance runs.
MG01-MG03 were verified and merged in #27. MG12 is an entirely
virtual backlog idea; MG10-MG12 have no implemented gameplay in this batch.
An additional standalone-page smoke check found an existing `mass-3d.html`
startup failure when optional Corpus route data is absent. At the coordinating
session's request, this batch also guards the route-dependent petal generation
when fewer than two points exist. Node regression cases cover absent, empty,
single-point and two-point routes; file-protocol smoke checks cover both the
standalone explorer without Corpus globals and the floor-plan page.

The #23 branch update merges the latest `origin/main` into
`jddcef-start-menu-concepts`. Corpus Christi is included in Eucharistic worship;
its canopy, lights and stations appear only for that rite, including custom
variants. Practice room, completion milestones and performance stars are
retained. Main's published decision IDs R204-R212 remain unchanged; menu
decisions are now R217-R223 and this integration is R224.
All five Node suites, every CI script syntax check and `git diff --check`
pass. Isolated headless Edge checks through `file://` at 1100 px and 390 px
each passed 57 assertions: all 22 presets, custom Corpus controls, every
layout, involvement icons, non-overflowing preview forms, Path, the three
Practice exercises, and starting/resuming an existing Corpus celebration.
No page errors or network requests were recorded.

The next #23 branch update merges `origin/main` through #28 (`a2f8e75`),
retaining MG10-MG12 alongside Card stacks and the contextual Corpus controls.
Conflicts retained both menu and hands-on regression blocks. Main's published
R213-R216 remain unchanged; branch-only menu/integration decisions are now
R217-R224, and this update is R225. All five Node suites and every CI-listed
syntax check pass. Isolated `file://` Edge checks at 1100 px and 390 px each
passed 190 assertions covering all four layouts, all six Practice entries,
three-star Assisted completion of MG10-MG12, independent records, retained
setup/renderer, Path and unfinished-game resume. No page errors or network
requests were recorded.

### Open items and backlog

- [ ] Mini-games: track ideas and implementation status in
      [`MINI-GAMES.md`](MINI-GAMES.md) (R208).

- [ ] Issue #1: regenerate the congregation audio with the four-voice mix.
- [x] Owner: create a Formspree or Basin form and set `FEEDBACK_ENDPOINT` in
      `feedback-config.js` (configured with Basin).
- [ ] Optional owner review of other recorded choices in `GAME-DECISIONS.md`.
      R77 (centre aisle without side aisles) and R17 (calendar) are confirmed
      in R206-R207 and need no further decision.
- [ ] Latin audio pack is partial.
- [ ] Roadmap for the Path (R96, R97). The celebrations are already on the map
      as "In preparation"; adding a `preset` to a celebration in
      `CELEBRATIONS` makes it playable and creditable.
      1. ~~Rite registry~~ done in round 14 (`RITES` in `mass-scenarios.js`).
      2. ~~Exposition and Benediction~~ done in round 14
         (`mass-rite-exposition.js`); the Deacon form, cope and humeral
         veil in round 16.
      3. ~~Mass with the Bishop~~ done in round 17 (mitre- and
         crozier-bearers in vimps; R119–R126); ~~Confirmation~~ in round 18
         (R127–R136).
      4. ~~Christmas Mass during the Night~~ done in round 19 (R137–R146);
         ~~Candlemas~~ in round 20 (R147–R153, indoor form only);
         ~~Ash Wednesday~~ in round 21 (R154–R160);
         ~~Palm Sunday~~ in round 24 (R175–R181).
      5. ~~Corpus Christi procession~~ done in round 29 (R204; outdoor route,
         optional local-custom elements).
      6. The Triduum: ~~Holy Thursday~~ done in round 26 (R188–R194);
         ~~Good Friday~~ done in round 27 (R195–R201); the Easter Vigil.
      7. ~~Baptism of children~~ done in round 22 (within Mass and outside
         Mass with the Priest or Deacon; R161–R167).
      8. ~~Funerals~~ done in round 23 (Funeral Mass and the funeral
         liturgy outside Mass; R168–R174). The Vigil and the Rite of
         Committal (outdoors) are left for later.
      9. Later: Vespers with Benediction, weddings.

```mermaid
flowchart TD
  F[1 Weekday Mass] --> S[2 Sunday Mass] --> SI[3 Sunday with incense] --> SO[4 Solemnity]
  SO --> B[5 Mass with the Bishop] --> N[6 Christmas]
  S --> AL[Adoration, lay-led] --> EB[Exposition and Benediction] --> CC[Corpus Christi procession]
  SI --> EB
  SO --> CA[Candlemas] --> AW[Ash Wednesday] --> PS[Palm Sunday]
  S --> BA[Baptism] --> CF
  SI --> FU[Funeral]
  B --> CF[Confirmation]
  N --> HT[Holy Thursday]
  PS --> HT
  CC --> HT
  CF --> HT
  HT --> GF[Good Friday] --> EV[Easter Vigil]
```
- [x] Local surface textures on Standard and High (round 10); Low stays
      untextured and the High-only extension hook remains available.
- [ ] Future: a full first-person mode for every role, extending today's
      first person with hints.
- [ ] Parish pilot: collect one rights-cleared reference pack and measured/
      estimated floor sketch; review a block model before adding custom
      shell geometry, levels or irregular routing. The current template does
      not prove every sanctuary movement is collision-free.
- [ ] Parish intake (round 15): run the `docs/PARISH-INTAKE.md` agent over
      the owner's material, review in `parish-review.html`, and apply the
      decisions. Then extend the shell for spec fields that only reach the
      report today: left/behind sacristy, cruciform or apsed plans, belfry
      and roof pitch.
- [ ] Later parish contributions: reviewed patch export/import using stable
      object IDs, base revision and expected old values; no automatic upload
      or patch merge exists yet. Full-profile JSON is the current handoff.
