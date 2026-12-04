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
| MG01 | Know your church | Done | Find a named vessel, book, furnishing or place in the 3D scene. Beginner hints show a picture; Expert clues describe the target. Vary targets and church layouts. First release: five visible targets per round, named or description clues, picture hints and accessible numbered scene markers; upgraded with step pips, framed hints, Reset view, smooth camera focus on found targets and audio cues. | [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; hub/UX polish (local) |
| MG02 | Sacristy scramble | Done | Four labelled ordinary Mass arrangements, using the existing shared preparation rules. Visual upgrade: illustrated cupboard and furnishing board, movable object cards, pick/tap or keyboard placement, optional mouse drag, visible placements, drop-target glow, placement counter, feedback, audio cues and reset. Other celebrations and missing-stock variations remain future work. | Baseline [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; visual upgrade [PR #29](https://github.com/jddcef/mass-sim-liturgy/pull/29), merged; polish (local) |
| MG03 | Line up the procession | Done | Arrange the available ministers and their carried objects for the selected scenario. Four labelled ordinary Mass arrangements; visual centre-aisle board with illustrated minister rank cards (cross/candles sharing one wide rank), Earlier/Later buttons, mouse drag-and-drop reordering and inline carried-object selectors. | [PR #27](https://github.com/jddcef/mass-sim-liturgy/pull/27), merged; visual aisle upgrade (local) |
| MG04 | What comes next? | Done | Six seeded questions per round across Sunday Mass, Weekday Mass and Sunday Mass with incense: four "what comes immediately next?" moment cards (supporting 1-4 keys) and two 4-step liturgical sequence ordering challenges with sourced GIRM/Order of Mass explanations. | Implemented (local) |
| MG05 | Book-marker challenge | Done | Prepare four colour-coded silk ribbons in an illustrated two-page book spread (Priest Sunday Missal, Priest Weekday Missal, Deacon Book of the Gospels & Prayers, Congregation Pew Missal), then find four prompted passages using quick-jump bookmark tabs and Beginner or Expert excerpt clues. | Implemented (local) |
| MG06 | M.C. spot-check | Done | Six seeded illustrated before-Mass scenes per round: four faults and two correct scenes. Click a misplaced book/chalice or a furnishing missing preparation, or choose Nothing wrong; optional hints, step pips, keyboard/touch controls, audio cues and sourced explanations. Supported set only: Lectionary/ambo, Missal/chair, chalice/credence, white altar cloth. Fixed training church, not saved parish geometry. Missed cues, special rites and broader audits remain future work. | [PR #29](https://github.com/jddcef/mass-sim-liturgy/pull/29), merged; polish (local) |
| MG07 | Route rehearsal | Idea | Guide a server or usher between assigned places without cutting through benches or using an unsuitable shortcut. Vary layouts, start points and destinations. | Not started |
| MG08 | Pack away properly | Done | Sort ten seeded after-Mass tasks across four ordinary Mass arrangements into three illustrated bins: Do / Put away, Not used in this Mass, and Refuse / Never do (covering unsafe/improper traps such as charcoal in a rubbish bin or pouring Precious Blood away). | Implemented (local) |
| MG09 | Sound-desk rehearsal | Idea | Match cues to slides or audio tracks, then start or fade them appropriately. Vary cue sequences and simulated equipment problems. | Not started |
| MG10 | Swing the thurible | Done | Recreated as a real-time 3D sanctuary scene (`Practice3D`) with a foreground swinging brass thurible, continuous cosine pendulum, shrinking green approach ring, clickable glowing sanctuary target badges (`left`, `centre`, `right`), click-anywhere canvas swings, 3D forward swing animations and incense smoke bursts, combo streak counter, plus Slow and untimed Assisted options. Not a universal incensation rubric. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D recreation (local) |
| MG11 | Light the candle | Done | Real-time 3D candlelit sanctuary (`Practice3D`) featuring progressive difficulty across all three distinct 3D candles: Small candle (Easy, open wick), Tall candle (Medium, shallow wax well), and Easter Candle (Hard, deep wax crater with crimson Cross, `Α`/`Ω`, and incense studs), plus a **`✂ Trim wax rim`** boost (`X`) that removes the wax rim and widens target reach/steadiness without penalty, smooth camera gliding, 3D brass taper with organic breeze tilt, direct pointer/touch steering, hold-to-ignite and `L` instant light, completion overlay (`Finish & Save` / `Play Again`), and `↻` reset icon. Game progression only, not a ritual lighting order. Standard, Slow and untimed Assisted controls. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D recreation (local) |
| MG12 | Light the charcoal for the thurible | Done | Real-time 3D sacristy censer scene (`Practice3D`) featuring an open brass thurible bowl holding three sculpted 3D charcoal briquettes with dynamic emissive glow, floating target halo, expanding pulse ring and ember spark bursts, wheel/arrow glow controls, click-to-pulse, completion overlay, and `↻` reset icon. No real-world units, ignition procedure, actual flame or hot-equipment practice instructions. Slow and untimed Assisted controls. | [PR #28](https://github.com/jddcef/mass-sim-liturgy/pull/28), merged; 3D recreation (local) |
| MG13 | At the altar | Done | First-person 3D altar view (`Practice3D`) showing two animated priestly hands in green chasuble/white alb sleeves across three replayable sequences (**Full Altar Sequence**, **Preparation of the Altar & Gifts** [GIRM 73–74, 139, 141–142], and **Fraction & Commingling (*Agnus Dei*)** [GIRM 83, 155]): spread the corporal, place the Roman Missal and purificator, centre the paten and chalice, break the two-piece 3D Host over the paten, detach a small particle, and place it in the chalice, with clickable 3D zones/Host halves, HUD quick-action strip, liturgical prayer ribbon, hints/skips, `↻` reset, and automatic **Finish & Save / Play Again** banner. | Implemented (local) |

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
