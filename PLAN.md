# Family Escape Room – Plan

Platform with a game-selection hub. Game #1: **"The Bear Family at the Amusement Park"**. Rules for the code are in `CLAUDE.md`; decision history in `PROJECT_NOTES.md`.

## 1. Goal
Online, cloud-hosted family escape room (Hebrew RTL + English) with a **game-selection hub**; more games will be added later. First mode: whole group vs. the computer on **one shared screen** (typically ~15 adults + 5 children, no fixed roles). Later modes: multiple computers (room code), then everyone vs. everyone.

## 2. Story (game #1)
The Bear family spends a magical day at an old, magnificent amusement park. While queuing for an attraction, all lights go out, the rides stop and the music cuts off. Mom and Dad discover their little son **Plaude** has vanished. The blackout is no accident: strange signs, clues and riddles appear around the park. The players move through the park's rides, solve puzzles so people stuck on the stalled rides can get off, and gather clues to find Plaude. A **secret control room** runs all the rides.
**Backstory:** the park's rides once ran by solving puzzles (the founder's playful system). It was retired, and Plaude seems to have accidentally re-enabled it. Warm and funny, nobody is blamed, nothing scary.

## 3. Deadline and pacing
- A visible **"riders' wait" countdown** (the computer opponent + friendly narrator): nobody should be left stranded on a ride not knowing when they get down. Not a sunset.
- **Fixed ride order** (no free choice). Admin picks game length; it sets the number of rides (data table, tunable): **45 min = 4, 60 min = 6** (at most 6 rides in the whole game; the 90-minute / 8-ride option is dropped), then the control-room finale. Each ride = 2-3 puzzles plus child-key moments. Every prefix of the ride order must work as a complete story.
- **On timeout (decided):** the game does not stop. Staff safely bring the remaining riders down and the finale still plays. Going over time costs points per started minute of overrun (see section 5a). Nobody is ever stuck.

## 4. Game flow (shared screen)
1. **Hub** – card per game (cover, name, text, "coming soon"), language switch.
2. **Setup (admin)** – number of adults (at least one; names optional), number of children (may be zero) with name, age and level (easy/medium/hard) entered by the admin for each child, no defaults, hints policy (off / on request / automatic + max tokens), game length (45/60), language.
3. **Intro clip** (skippable) – family at the park, blackout, Plaude gone, the old "rides run on puzzles" legend.
4. **Each ride, in order:** arrival clip → 2-3 puzzles (the group discusses aloud, anyone at the screen answers) → child-key moments → ride restarts, riders climb down (clip) → clue card toward Plaude and the control room.
5. **Control room finale** – clues and pieces open it, power returns, the mystery is explained, Plaude is found, the park lights up.
6. **Summary** – personal page per child (turns, unlocks, badge, no score); team page with the family score and its full itemized report (time, hints, rides restarted).

## 5. Children and fairness
- **Turn system is children only, randomized.** Adults are never in the order. The pick is random, weighted toward children with the fewest turns, and never the same child twice in a row (when there is more than one), so nobody can predict their turn.
- **Child-key puzzle:** a group puzzle has a missing piece; the screen says "<Name>, the team needs you!" with a question matched to that child's age/level. It returns a uniform **piece** (digit/colour/word/symbol), so group puzzles never depend on age or level.
- A child is never a blocker: hints per policy, and if a child is stuck an adult guides them. There is no fallback mechanism and no extra penalty.
- Questions: hand-written he/en bank tagged by age/level/category (no AI generation). Per-player stats feed the summary.
- Turn weights: weight = `baseWeight` + `fairnessBoost` × (turns of the busiest child − this child's turns), from config `turns`.

## 5a. Scoring (decided)
One score for the whole family, no per-child score, and it may go below zero. Itemized lines: +puzzle bonus per solved puzzle (full bonus even after hints), +time bonus per full block of seconds left, −hint cost by hint number (a puzzle may override; the last cost repeats), −overrun penalty per started minute over. Wrong answers cost nothing. Starting values: +100, +1 per 10 s, −10/−25/−50, −20 per minute. All amounts live in `backend/config/default.json` under `scoring`, and the summary shows every line.

## 6. Group size (proposal, unconfirmed)
Adults count may drive config rules: few adults → more child-key slots, more generous hints; 10+ adults → group puzzles split into 2–4 parts so more people take part. Decide in the puzzle session.

## 7. Platform structure
```
games/<game-id>/  manifest.json · story.json · locales/ · questions/{he,en}.json · assets/ (owner's clips/images/audio)
backend/          (Node, Render) config/default.json · schemas/ · src/{config,validation,games,i18n,puzzles,engine}/ · test/
                  src/puzzles/ (registry + one validator per type) · src/engine/ (scheduler, scoring, state machine)
frontend/         (static, Vercel) index.html · css/ (logical properties) · js/{i18n,...}.js · config.js (backend URL)
locales/          he.json · en.json (UI texts, each declares its name and direction)
```
Adding a game = adding a folder (no engine change); adding a puzzle type = validator + renderer + one registry entry. Socket.IO room per session so later modes are layers over the same events. Dependencies: `express`, `socket.io`, `ajv` (backend only). Media is supplied by the owner (the `demo/` prototypes are discarded and git-ignored). Scene player: skippable, mute, reduced-motion (still image instead of clip), captions from locale files.

## 8. Order of work (build first, design puzzles after)
1. Planning documents (done). The detailed stage list and progress live in `STEP.md`.
2. **Foundation (done):** Node/ESM project, folders, JSON schemas (manifest, story, questions, locales, config, piece), i18n + RTL CSS, config loader.
3. **Engine (done):** state machine (lobby, intro, stops with arrival / puzzles / departure, ending, finished; one session per game id), countdown, hint policy (off / on request / automatic, game-wide limit), family scoring, random-fair child scheduler (no fallback), per-player stats, puzzle registry with two generic types (multiple choice, number/word input), tests, headless simulated game. The per-stop puzzle list reaches the engine as a plan (not decided yet).
4. **Hub, setup and shared-screen client** (Stage 3), built in six approved parts:
   1. **Server layer for the engine:** HTTP routes to create a session and read its public state; Socket.IO events for intents (start, advance, answer, hint) and for pushing state to the screen; a server-side tick for automatic hints; a tested plan builder that turns a game pack into the engine's plan; all input validated at the boundary.
   2. **Tiny sample game** (`games/`, 1-2 placeholder rides) only so there is something to run; the full sample content is step 5.
   3. **Frontend hub:** a card per game from the manifests, language switch.
   4. **Admin setup screen:** children (name, age, level), number of adults, hint policy, game length, language.
   5. **Shared-screen client:** live state, countdown, the "<Name>, the team needs you!" announcement, puzzle renderers (client registry), hints UI.
   6. **Placeholder scene player and audio:** until the clips arrive each scene shows a placeholder card (title, caption, "clip goes here"); a real file at the story's media path replaces it with no code change. Skip, mute, reduced motion.
   Temporary decision: until the puzzle session, the plan builder takes each stop's puzzles from an optional `plan` file in the game pack (question ids per stop, with a `childTurn` flag), with its own schema. The puzzle session may replace or reshape it.
5. **Sample content:** 6 placeholder rides, 2 generic puzzles and 1 child-key question each, so 45/60 → 4/6 rides and the finale can be played end to end.
6. Pause for the owner's review after each step.
7. **Later planning session:** real puzzles and levels per ride, child-key pieces, control-room code, clip shopping list; then summary/polish and deploy (Render or Fly.io).

## 9. Verification
`node --test` passes; full game at 45/60 min shows 4/6 rides, countdown, children-only random turns, placeholders for missing clips, he/en RTL, summary; a dummy second game appears on the hub with no code change; play from a second device after deploy.

## 10. Open items
Hebrew spelling of Plaude; adults-count rules; ride themes and puzzles; final scoring numbers and turn weights (tune after playtests).
