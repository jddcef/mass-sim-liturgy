# Mini-game ideas and implementation status

Persistent backlog for optional practice games within the simulator. These are
ideas, not implemented features or approved ceremonial instructions. Update
this list as work progresses; keep stable IDs when renaming an idea.

## Status key

- **Idea**: recorded, not yet selected for implementation.
- **Planned**: scope agreed, implementation not started.
- **In progress**: being implemented; link the issue or pull request.
- **Done**: playable, verified and merged; link the pull request.
- **Deferred**: retained for later, with the reason recorded.

Existing questions, routes, objects and animations can be reused, but do not
make a standalone mini-game Done.

## Ideas

| ID | Mini-game | Status | Gameplay and replay variations | Delivery reference |
|---|---|---|---|---|
| MG01 | Know your church | Done | Tap a numbered marker in the simulator's 3D church to fly in, then confirm or keep looking. Five targets, clues by name or description, optional hint. | [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; hub/UX polish (local); full-screen 3D rebuild (R271-R275) |
| MG02 | Sacristy scramble | Done | One object at a time in hand; tap the 3D place where it belongs or leave it in the cupboard. Twelve objects, four labelled ordinary Mass arrangements, with today's arrangement always in view. Other celebrations and missing-stock variations remain future work. | Baseline [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; visual upgrade [PR #29](https://github.com/jddcef/mass-sim-liturgy/pull/29), merged; polish (local); full-screen 3D rebuild (R271-R275) |
| MG03 | Line up the procession | Done | Tap the 3D minister who goes next, then choose what they carry; they walk into line and the procession sets off. Four labelled ordinary Mass arrangements; first tries score. | [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; visual aisle upgrade (local); full-screen 3D rebuild (R271-R275) |
| MG04 | What comes next? | Done | Six seeded questions (Sunday, weekday, Sunday with incense): 3D ministers act out the moment, then choose what follows, or tap four moments in order. Sourced explanations. | Implemented (local); full-screen 3D rebuild (R271-R275) |
| MG05 | Book-marker challenge | Done | 3D book with turning pages (Priest Sunday, Priest weekday, Deacon, people): mark four texts with coloured ribbons, then recall which ribbon opens the book at each. | Implemented (local); full-screen 3D rebuild (R271-R275) |
| MG06 | M.C. spot-check | Done | Six seeded 3D before-Mass scenes, four faults and two correct. Tap what is wrong or All correct; the camera shows it being put right. Supported set only: Lectionary/ambo, Missal/chair, chalice/credence, white altar cloth. Missed cues, special rites and broader audits remain future work. | [PR #29](https://github.com/jddcef/mass-sim-liturgy/pull/29), merged; polish (local); full-screen 3D rebuild (R271-R275) |
| MG07 | Route rehearsal | Done | Draw the way with a finger on a tilted 3D plan, or steer with arrow buttons; the server walks it. Six seeded errands for servers, ushers and readers, with a queue, pram or flowers in the way. One training church; other layouts remain future work. | Implemented (local); R276-R282 |
| MG08 | Pack away properly | Done | Ten seeded after-Mass tasks shown as 3D objects: Do it, Not used today, or Never do this (unsafe or improper traps such as lit charcoal in a rubbish bin). Three ordinary Mass arrangements. | Implemented (local); full-screen 3D rebuild (R271-R275) |
| MG09 | Sound desk | Done | Eight seeded moments of the Mass: raise only the faders needed (Priest, ambo, music), choose the slide, keep silences silent and turn down a squealing microphone. Easy, Full speed and No timing. | Implemented (local); R276-R282 |
| MG10 | Swing the thurible | Done | First-person 3D thurible. A ring closes left, centre or right; swing when it is green by tapping, swiping, buttons or arrow keys. Easy, Full speed and No timing. Not a universal incensation rubric. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D recreation (local); full-screen 3D rebuild (R271-R275) |
| MG11 | Light the candles | Done | Five lighters on a bench, to pick up at any time: gas lighter (drag, against the breeze), matches (swipe along the box; a wild stroke snaps the match, and it burns down), taper (lit at a lamp or a burning candle, goes out when rushed), electric arc (exact aim, hold a button, short charge) and blow torch (kicks, and melts the wax, which runs, drips and bends over). Five levels; Easy, Full speed and No timing. Game progression only, not a ritual lighting order. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D rebuild (R271-R275); lighters and levels (R470-R480) |
| MG12 | Light the charcoal for the thurible | Done | 3D thurible bowl with three coals: hold to glow, let go in the green. Easy, Full speed and No timing. No real-world units, ignition procedure or hot-equipment instructions. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D recreation (local); full-screen 3D rebuild (R271-R275) |
| MG13 | At the altar | Done | First-person 3D altar with the Priest's hands: pick up the next item and tap its place, then break the Host, detach a particle and place it in the chalice (GIRM 73-74, 83, 139, 141-142, 155). Both parts, preparation only, or fraction only. | Implemented (local); full-screen 3D rebuild (R271-R275) |
| MG14 | Ring the tower bells | Done | Rhythm game: lights slide down four bell ropes; pull each at the ring, hold for a peal. The Angelus, a call to Mass and four hymn tunes, with questions on when bells stay silent. Easy, Full speed and No timing. | Implemented (local); R276-R282 |
| MG15 | Colour of the day | Done | Vest the Priest (alb, stole, chasuble), then choose the liturgical colour for eight seeded days (GIRM 336-337, 346). | Implemented (local); R276-R282 |
| MG16 | Ring the altar bell | Done | Watch the Priest during shortened Eucharistic Prayer II or III and ring at the epiclesis and at the showing of the Host and the chalice (GIRM 150). Easy, Full speed and No timing. | Implemented (local); R276-R282 |
| MG17 | Carry the candle | Done | Hold Walk to stay level with the processional cross, hold Shield when a draught blows. Easy, Full speed and No timing. | Implemented (local); R276-R282 |
| MG18 | Build the nativity scene | Done | Eleven seeded figures: drag or tap each to its place, or keep it for later. Then Christmas night, the Epiphany with the meaning of the three gifts, and free arranging with extra visitors. With or without clues. | [PR #39](https://github.com/jddcef/mass-sim-liturgy/pull/39) (merged); R315-R319 |
| MG19 | Decorate the Christmas tree | Done | Turn the tree to wind on the lights, hang six of fourteen seeded Bible signs, decorate freely all round, choose the top and the gift that matters, then light it. Signs of the story or Just decorate. | [PR #39](https://github.com/jddcef/mass-sim-liturgy/pull/39) (merged); R315-R319 |
| MG20 | Watch the Priest | In progress | See the Priest from the side and notice eleven seeded signs of eyes, head and hand among the ordinary gestures of the Mass and three distractions; then go to him, or see to the book, light or sound. Easy, Full speed and No timing. | R350-R357 |
| MG21 | Fold a palm cross | In progress | One strip of palm bends under the finger through the twelve real steps. The player places four folds; without hints, also chooses what comes next. No timer. | R382-R387 |
| MG22 | Late for Mass! | In progress | A three-lane run from home to the church door against the clock: go round or jump 28 seeded obstacles with a Cape Town flavour, and pick up the coins of the collection envelope. Quicker on the way and from round to round; a crash ends the run. | R390-R395 |
| MG23 | Did you know? | In progress | A quiz of 58 sourced questions, each with a short fact. One player, or up to six who pass one phone round; every right answer lights a candle. | [PR #53](https://github.com/jddcef/mass-sim-liturgy/pull/53); R400-R405 |
| MG24 | Parish charades | In progress | Party game for one phone on the forehead: the others explain or act a word, the holder guesses. Auto (easy words first, then slowly harder) or eight packs (about 230 cards, each with a hint for whoever explains), one to four teams, 60 or 90 seconds, tilt or buttons. Words seen today come last. More packs and languages remain future work. | [PR #52](https://github.com/jddcef/mass-sim-liturgy/pull/52); R410-R416 |
| MG25 | Dress the altar servers | In progress | Four seeded servers in the sacristy: put on and straighten the alb, collar, sleeve, hem and long hair, and tie the cincture with a girth hitch in six steps. Check the group until everyone is ready. No timer. | R410-R415 |
| MG26 | Open the church | In progress | One walk from the gate to the big doors: remote, sacristy key, bars, bolts and the church key, and a timed bonus at the toilet door. The lock shows the metal, head and teeth of its key. Seven levels: 10 to 18 keys, more look-alikes, a padlock and a torch when the electricity is off. | R460-R466 |
| MG27 | Candles and brass | In progress | Trim drips and an uneven rim off a candle that turns on a board: knife, and from level 2 a little saw for the thick rim. Lighting the candle softens the wax; cold wax breaks, too soft wax dents. Then rub the candlestick to and fro with polish and with a cloth that gets black, until the room is mirrored in it. Four levels, to the Easter Candle. No timer. | R490-R498 |
| MG28 | Care for the altar linens | In progress | Training: sort the linens of a Mass, rinse by hand what touched the Sacred Species, pour that water into the sacrarium or on the earth, wash out the stains, iron, and fold corporal, purificator and finger towel edge by edge. The cover of the pall goes back on its board, the altar cloth on a tube. Four levels, the last from memory. No timer. | R520-R531 |

## Levels

Every game except MG24 has further levels (R439-R453, MG11 R475). They are listed
in `PRACTICE_LEVELS` in `mass-game-logic.js`. A new game should have some too:
keep the first entry empty, say what is new in `note` (and in `timed`, if it is
a quicker pace), and read the rest in the scene as `c.rules`. The question or
instruction belongs in `c.task`, which stands right above the choices.

## Proposed practice-room design

These are starting suggestions, not a committed implementation order:

- Begin with MG01, MG02 and MG03, reusing the existing scene and game data.
- Offer a Practice room from setup, with roughly 1-3-minute rounds, optional
  hints, retries and short explanations after mistakes.
- Keep mini-game completion and performance stars separate from celebration
  milestones. Do not make a passing score a prerequisite for those milestones.
- Use accuracy and control rather than speed as the general emphasis. MG10
  explicitly uses timing as its practice mechanic; offer accessible alternatives.
- Keep the lighter, matches, flame and thurible activities entirely virtual.
  Avoid graphic injury, real-world fire-handling instructions or prompts to
  practise with actual flame or hot equipment.
- Consult Magisterium before implementing liturgical patterns, procession
  orders or handling rules as correct answers. The Easter Candle endpoint is
  the user's game-progression idea, not a claim about ritual candle-lighting
  order.
- Preserve offline `file://` support, classic scripts and low-spec graphics.

## Maintaining this list

When work starts, update the status and link the work. Mark an item Done only
after its playable behavior has been verified and merged. Record any remaining
scope in the same row or a linked issue. Add new ideas with new IDs rather than
replacing existing entries.
