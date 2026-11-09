# Family Escape Room – Project Notes (read this first in a new session)

Status: plan approved (see `PLAN.md`); Stages 1-2 done, Stage 3 nearly done, deploy uploaded (Render and Vercel created; `CORS_ORIGINS` on Render and NetFree opening still to confirm, then test). Current state in `STEP.md`.

## Goal
An online, cloud-hosted family escape room platform for children and adults, with a **game-selection hub** (more games will be added). Modes eventually: everyone vs. the computer (shared screen, then multiple computers) and everyone vs. everyone. Languages: Hebrew (RTL) + English.

## Decisions made
- **Build step by step.** First mode: everyone vs. the computer, one shared screen. Typical group: ~15 adults + 5 children, no fixed roles.
- **Platform:** home page = hub listing games from `games/*/manifest.json`. A game = data pack `games/<game-id>/` (manifest, story, questions, assets). Adding a game needs no engine change. (Replaces the earlier `stories/` layout.)
- **Game #1: "The Bear Family at the Amusement Park".** Lights go out at an old amusement park, rides stall, little **Plaude** vanishes. Players go through the rides in a **fixed order**, solving puzzles so riders can get off, collecting clues to find Plaude; a secret control room runs the rides (finale). Backstory: the rides once ran by solving puzzles; Plaude seems to have accidentally re-enabled that mode. Warm, nothing scary. (Replaces the earlier "retrace the trip / Pip / sunset / favorite doll" story.)
- **Computer opponent:** a visible "riders' wait" countdown + a friendly narrator. Its purpose: nobody should be stranded on a ride not knowing when they get down.
- **Game length (admin):** 45 min = 4 rides, 60 = 6, 90 = 8 (data table, tunable), then the control-room finale. Timeout: the game does not stop; staff bring riders down safely and the finale still plays. Going over time costs points in proportion to the overrun (see Scoring).
- **Scoring (decided):** one score for the whole family, no per-child score. Every solved puzzle gives a bonus; remaining time gives a bonus; each hint costs points, and the cost depends on which hint it is (default per hint number in config, a puzzle may override it in its question file). Going over time costs points per minute of overrun (the longer the overrun, the bigger the deduction), so an overrun of minutes costs little and an hour costs a lot. The score may go below zero. The final report lists every line: puzzle bonuses, time bonus, each hint with its cost, and the overrun (minutes over and points deducted). All amounts live in config, never in code. Starting values (in `backend/config/default.json`, to tune): puzzle +100, time bonus +1 per full 10 s left, hints -10 / -25 / -50 (the last cost repeats for further hints), overrun -20 per started minute. A puzzle solved after hints still gets the full bonus (the hints cost points separately), and wrong answers cost nothing.
- **Child turn weights (decided):** weight = `baseWeight` + `fairnessBoost` × (turns of the busiest child − this child's turns), linear, in config `turns` (1 and 1 to start; tune after playtests).
- **Children:** a group puzzle may have a missing piece (digit/colour/word/symbol). A "child key puzzle" supplies it: "<Name>, the team needs you!", question matched to that child's age and level (set by admin). Uniform piece so group puzzles don't depend on age/level. A child is never a blocker: if a child is stuck, an adult guides them, and no separate fallback mechanism or penalty exists (decided).
- **Turn system: children only, randomized.** Adults are never in the order. Weighted toward children with the fewest turns, never the same child twice in a row (if more than one), unpredictable. (Replaces "round-robin".)
- **Admin setup (decided):** the admin enters how many adults (at least one) and how many children (may be zero), and for each child the name, age and level (easy/medium/hard) by hand; no preset values for people and no auto-suggested level. If a game has no children, a child-turn puzzle is played as a normal group puzzle (temporary; Stage 5 must design the no-children variant of child-key puzzles). Earlier wording: children (name, age, level easy/medium/hard auto-suggested), number of adults (names optional), hints policy (off / on request / automatic, max tokens), game length, language.
- **Hint policy (decided):** admin picks off / on request / automatic and a max number of hints for the whole game. Automatic: first hint after `autoFirstAfterSeconds` on a puzzle, then one every `autoRepeatSeconds` (config `hints`, 90 / 60 to start); in automatic mode the family cannot also ask. Each hint is charged by the scoring rules.
- **Stage 3 plan-file (temporary, decided):** until the puzzle session, the engine's plan is built from an optional `plan` file in each game pack (question ids per stop, with a `childTurn` flag), validated by its own schema. Stage 5 may replace or reshape it.
- **Questions:** hand-written bank only (JSON, he + en, tagged by age/level/category). No AI generation.
- **Summary:** personal summary for children only (turns and puzzles unlocked on their turns, no score); adults appear together as one line, with no individual stats; team summary with the family score and its full breakdown (see Scoring). **The team answers as a whole (decided):** there is no "who is answering" field; a child's turn credits that child, and a group puzzle belongs to the team. Whether to drop the per-child summary too is left for later.
- **Game lengths (decided):** 45 / 60 / 90 minutes (4 / 6 / 8 rides). The 90-minute option exists in the sample game but plays only 2 placeholder rides until the real rides are designed. Stage 4 (sample rides) is skipped; the puzzles are designed first (Stage 5).
- **Child age (decided):** whole numbers only; a fractional age is refused with a clear message (the admin rounds it).
- **Hosting (decided):** backend on Render (free tier sleeps when idle), frontend on Vercel Hobby (personal, non-commercial use). Videos and images are not stored in Vercel or GitHub; they go to an external store behind `mediaBaseUrl` (decided at deploy time). The owner's network uses NetFree, which blocks unclassified sites, so the hosting sites must be unblocked before testing the cloud version.
- **Sound (open):** there is no narration, effects or music yet; only the owner's clips carry sound. Whether to add any is undecided.
- **Media: supplied by the owner** (video clips, images). Nothing is drawn in code. Until clips arrive, the scene player shows placeholder cards; a real file at the story's media path replaces them. Skippable, mute, reduced-motion shows a still. The early `demo/` prototypes were rejected and are git-ignored.
- **Stack/hosting:** separate apps. `backend/` = Node + Express + Socket.IO + ajv, on **Render**. `frontend/` = static (no framework, no build step), on **Vercel**. They talk over HTTP API + Socket.IO (CORS origins in backend config, backend URL in one frontend config file). Render free tier sleeps when idle: the client shows a "waking the game server" message; always-on instance to be considered at deploy time.
- **Media:** served from a CDN via a `mediaBaseUrl` config value (which CDN is decided at deploy stage). Stories hold relative paths only. Clips short and compressed (about 720p H.264 MP4).
- **Many games at once:** every game is a separate session with its own id; no global state. Sessions live in memory (a restart ends running games). One Render instance only for now.
- **Layout:** `backend/{src,schemas,config,test}`, `frontend/{index.html,js,css}`, `games/<id>/{manifest.json,story.json,locales/,questions/,assets/}`, `locales/{he,en}.json` (UI strings, each declares its name and dir).

## Build order (Step 1)
1. Foundation and data contracts (ESM project, schemas, i18n + RTL CSS, config loader).
2. Engine and puzzle plugins (state machine, countdown, hints, scoring, random-fair scheduler, stats, tests, simulated game); generic puzzle types first (multiple choice, number/word input).
3. Hub, setup and shared-screen client with placeholder scene player.
4. Sample content: 8 placeholder rides, so 4/6/8 rides play end to end.
5. Later: real puzzles/levels (planning session), summary, polish, deploy.
Later steps: more puzzle types; multiple computers (room code); everyone vs. everyone.

## Verification (when built)
`node --test` passes; full game at 45/60/90 min (4/6/8 rides), countdown, children-only random turns, placeholders, he/en RTL, summary; dummy second game appears on the hub with no code change; play from a second device after deploy.

## Open items
- Final scoring numbers (puzzle bonus, time bonus rate, hint costs, overrun rate per minute): starting values are in Scoring, tune after playtests.
- Hebrew spelling of Plaude.
- Whether the number of adults changes the game (e.g. split puzzles for 10+ adults): proposal in `PLAN.md`.
- Real puzzles/levels per ride, child-key pieces, control-room code, clip shopping list: next planning session.
- Which CDN for media (Vercel static, Cloudflare R2, other): decide at the deploy stage.
- `PLAN.md` was brought up to date with these decisions (layout, scoring, timeout, no fallback).
