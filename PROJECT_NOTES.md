# Family Escape Room – Project Notes (read this first in a new session)

Status: plan approved (see `PLAN.md` for the full plan); build starting. Only docs exist so far.

## Goal
An online, cloud-hosted family escape room platform for children and adults, with a **game-selection hub** (more games will be added). Modes eventually: everyone vs. the computer (shared screen, then multiple computers) and everyone vs. everyone. Languages: Hebrew (RTL) + English.

## Decisions made
- **Build step by step.** First mode: everyone vs. the computer, one shared screen. Typical group: ~15 adults + 5 children, no fixed roles.
- **Platform:** home page = hub listing games from `games/*/manifest.json`. A game = data pack `games/<game-id>/` (manifest, story, questions, assets). Adding a game needs no engine change. (Replaces the earlier `stories/` layout.)
- **Game #1: "The Bear Family at the Amusement Park".** Lights go out at an old amusement park, rides stall, little **Plaude** vanishes. Players go through the rides in a **fixed order**, solving puzzles so riders can get off, collecting clues to find Plaude; a secret control room runs the rides (finale). Backstory: the rides once ran by solving puzzles; Plaude seems to have accidentally re-enabled that mode. Warm, nothing scary. (Replaces the earlier "retrace the trip / Pip / sunset / favorite doll" story.)
- **Computer opponent:** a visible "riders' wait" countdown + a friendly narrator. Its purpose: nobody should be stranded on a ride not knowing when they get down.
- **Game length (admin):** 45 min = 4 rides, 60 = 6, 90 = 8 (data table, tunable), then the control-room finale. Timeout behaviour proposed (staff bring riders down safely, finale still plays, summary says "finished after time"), to confirm.
- **Children:** a group puzzle may have a missing piece (digit/colour/word/symbol). A "child key puzzle" supplies it: "<Name>, the team needs you!", question matched to that child's age and level (set by admin). Uniform piece so group puzzles don't depend on age/level. A child is never a blocker (hints, family help, fallback with small time penalty).
- **Turn system: children only, randomized.** Adults are never in the order. Weighted toward children with the fewest turns, never the same child twice in a row (if more than one), unpredictable. (Replaces "round-robin".)
- **Admin setup:** children (name, age, level easy/medium/hard auto-suggested), number of adults (names optional), hints policy (off / on request / automatic, max tokens), game length, language.
- **Questions:** hand-written bank only (JSON, he + en, tagged by age/level/category). No AI generation.
- **Summary:** personal page per child (turns, unlocks, badge); team summary.
- **Media: supplied by the owner** (video clips, images). Nothing is drawn in code. Until clips arrive, the scene player shows placeholder cards; a real file at the story's media path replaces them. Skippable, mute, reduced-motion shows a still. The early `demo/` prototypes were rejected and are git-ignored.
- **Stack/hosting:** Node + Express + Socket.IO, static front end, Render or Fly.io.

## Build order (Step 1)
1. Foundation and data contracts (ESM project, schemas, i18n + RTL CSS, config loader).
2. Engine and puzzle plugins (state machine, countdown, hints, random-fair scheduler, stats, tests, simulated game); generic puzzle types first (multiple choice, number/word input).
3. Hub, setup and shared-screen client with placeholder scene player.
4. Sample content: 8 placeholder rides, so 4/6/8 rides play end to end.
5. Later: real puzzles/levels (planning session), summary, polish, deploy.
Later steps: more puzzle types; multiple computers (room code); everyone vs. everyone.

## Verification (when built)
`node --test` passes; full game at 45/60/90 min (4/6/8 rides), countdown, children-only random turns, placeholders, he/en RTL, summary; dummy second game appears on the hub with no code change; play from a second device after deploy.

## Open items
- Timeout behaviour (proposal above).
- Hebrew spelling of Plaude.
- Whether the number of adults changes the game (e.g. split puzzles for 10+ adults): proposal in `PLAN.md`.
- Real puzzles/levels per ride, child-key pieces, control-room code, clip shopping list: next planning session.
- `CLAUDE.md` still says `stories/<name>/` and "Round-robin child scheduling"; awaiting the owner's OK to update.
