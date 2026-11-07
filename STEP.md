# Steps – start here

One-page summary and progress tracker. Details: `PLAN.md` (full plan), `PROJECT_NOTES.md` (decisions), `CLAUDE.md` (code rules). After finishing a stage, tick its box and update "Current stage".

## What we are building
An online family escape room (Hebrew RTL + English) with a **game-selection hub**. Game #1: **"The Bear Family at the Amusement Park"** – the lights go out, the rides stall, little Plaude vanishes. Players solve puzzles ride by ride (fixed order) so riders can get off, collect clues, open the secret control room and find Plaude. A "riders' wait" countdown is the computer opponent.
First mode: everyone vs. the computer on one shared screen (~15 adults + 5 children). Children get random-but-fair turns ("<Name>, the team needs you!") that supply a missing piece for group puzzles; adults are never in the turn order.
Game length 45/60/90 min = 4/6/8 rides. Media (video clips, images) is supplied by the owner; placeholders until then.

## Current stage
**Stages 1 (foundation) and 2 (engine) are done (124 tests pass); Stage 3 (hub and client) is in progress: parts 1 (server layer), 2 (sample game), 3 (hub) and 4 (setup screen) are done, 159 tests pass; parts 5 and 6 are drafted but unfinished.** The engine has the puzzle registry with the two generic types, random-fair child scheduler, family scoring, per-player stats, countdown, hint policy, game state machine with session manager, and a headless simulated game at 45/60/90 min. The server now creates sessions over HTTP and runs them over Socket.IO (tested with fakes only, not yet with a real socket client). Stage 1 was rebuilt together after the first version was deleted at the user's request (old code stays in git history, commit a3655f4). Layout: separate `backend/` (Render) and `frontend/` (Vercel), `ajv` for validation, media behind `mediaBaseUrl`, session-based games. Git: GitHub is `tamarshraiber/family-escape-room`; everything is committed and pushed. Open points: the hub was viewed in Chrome in Hebrew only; the play screen (parts 5-6) was written but never opened in a browser and is missing its UI texts.

## Stages
- [x] **Stage 0 – Planning:** story, flow, pacing, children/turn rules, platform structure (`PLAN.md`, `PROJECT_NOTES.md`, `.gitignore`).
- [x] **Stage 1 – Foundation (rebuilt together):** separate `backend/` (Node ESM; express, socket.io, ajv) and `frontend/` (static), JSON schemas (manifest, story, questions, locale, config, piece), config loader with env overrides and validation, locale and game-pack loaders, CORS from config, i18n + RTL-safe CSS. 47 tests pass (`npm test` in `backend/`). The frontend page still needs a look in a browser (needs a sample game so the server can start; serve `frontend/` on port 5173).
- [x] **Stage 2 – Engine:** game-agnostic state machine, countdown, hints policy, family scoring with a full itemized report (puzzle bonus, time bonus, hint costs by hint number, overrun penalty per minute, may go negative), random-fair child scheduler (no fallback mechanism: an adult guides a stuck child), per-player stats, puzzle registry with 2 generic types (multiple choice, number/word input), `node --test` tests, headless simulated game.
- [ ] **Stage 3 – Hub and client:** game-selection hub, admin setup screen, shared-screen client, child announcements, countdown/hint UI, placeholder scene player (skip, mute, reduced motion), audio module.
- [ ] **Stage 4 – Sample content:** 8 placeholder rides + control room finale so 45/60/90 → 4/6/8 rides play end to end; dummy second game proves the hub is data-driven.
- [ ] **Stage 5 – Puzzle and level design (planning session):** real rides, puzzles per ride, difficulty by child level, child-key pieces, control-room code, clip shopping list; decide adults-count rules, Hebrew spelling of Plaude.
- [ ] **Stage 6 – Real content:** implement the designed puzzles (new puzzle types as plugins), he/en texts and question banks, drop in the owner's clips.
- [ ] **Stage 7 – Summary and polish:** per-child and team summary, RTL/reduced-motion/mute/skip checks, mixed-age playtest.
- [ ] **Stage 8 – Deploy:** Render or Fly.io, play from a second device.
- [ ] **Later:** stages for multiple computers (room code), then everyone vs. everyone.

## Stage 1 rebuild – file checklist
Built together, each file explained in plain words.
- [x] Folders: `backend/{config,schemas,src/{config,games,i18n,validation},test}`, `frontend/{css,js}`, `locales/`
- [x] `backend/package.json` – project ID card, scripts, dependencies (express, socket.io, ajv)
- [x] `backend/config/default.json` – settings (port, CORS origins, media URL, folders, default language)
- [x] `backend/src/config/loadConfig.js` – reads settings, environment overrides, validates against `config` schema
- [x] `backend/schemas/` – `manifest`, `story`, `questions`, `piece`, `locale`, `config` (rulebooks for the JSON files)
- [x] `backend/src/validation/validator.js` – loads all schemas, `validate()` / `assertValid()` on top of ajv (checked by hand)
- [x] `backend/src/validation/loadJson.js` – reads a JSON file and validates it
- [x] `backend/src/games/loadGamePack.js` – `listGames()` for the hub, `loadGamePack()` for a whole game (not run yet: needs a sample game)
- [x] `backend/src/i18n/locales.js` – loads UI language files, `listLanguages()`
- [x] `backend/src/app.js` – HTTP API (`/api/health`, `config`, `languages`, `locales/:language`, `games`), CORS from config (routes checked by hand)
- [x] `backend/src/server.js` – startup: load and validate, then listen, Socket.IO attached (no events yet)
- [x] `backend/test/` – `helpers.js`, `config`, `validator`, `gamePack`, `i18n`, `app` tests
- [x] `locales/he.json`, `locales/en.json` – UI texts (the server cannot start without them)
- [x] `frontend/` – `config.js`, `js/i18n.js`, `css/base.css`, `index.html`

## Stage 2 – engine checklist
Built in small parts, each approved first and explained in plain words.
- [x] `backend/src/puzzles/` – `registry.js` (one place listing puzzle types), `multipleChoice.js`, `textInput.js`, `publicQuestion.js` (what the browser may see: no answers, no hints); tests in `backend/test/puzzles.test.js`
- [x] `backend/src/engine/childScheduler.js` – random-fair child turns (config: `turns`); tests in `childScheduler.test.js`
- [x] `backend/src/engine/scoring.js` – itemized family score (config: `scoring`; questions may set `hintCosts`); tests in `scoring.test.js`
- [x] `backend/src/engine/playerStats.js` – per-player stats (turns and unlocks) for the summary; tests in `playerStats.test.js`
- [x] `backend/src/engine/countdown.js` (riders' wait; goes negative instead of stopping) and `hintPolicy.js` (off / on request / automatic, game-wide max; config: `hints`); tests in `countdown.test.js`, `hintPolicy.test.js`
- [x] `backend/src/engine/gameSession.js` (state machine: lobby, intro, rides in fixed order with arrival / puzzles / departure, control room, ending, finished) and `sessionManager.js` (one session per game id); tests in `gameSession.test.js`. The per-stop puzzle list is handed in as a plan (not decided yet, Stage 5).
- [x] `backend/src/engine/simulateGame.js` – headless simulated game with placeholder puzzles and a fake clock at 45/60/90 min (4/6/8 rides); tests in `simulateGame.test.js`

## Stage 3 – hub and client checklist
Built in small parts, each approved first and explained in plain words. Details in `PLAN.md` section 8.
- [x] 1. Server layer for the engine: `POST /api/sessions` and `GET /api/sessions/:id`, Socket.IO intents (`src/sockets/`) with state pushes and a tick (config `tickSeconds`), `src/sessions/sessionService.js`, plan builder `src/games/buildPlan.js` and `plan.json` schema, input schemas (`setup`, `join-intent`, `answer-intent`); 146 tests pass. Not yet tried with a real socket client or a real game folder
- [x] 2. Tiny sample game `games/bear-family/` (2 placeholder rides + control room, he + en, `plan.json`; lengths 45 min = 1 ride, 60 min = 2 rides for now, Stage 4 grows it to 4/6/8); `backend/test/realGames.test.js` checks every shipped game; 152 tests pass; the real server starts and creates a game over HTTP
- [x] 3. Frontend hub: `frontend/js/{main,hub,media}.js`, cards from `GET /api/games` (now with titles per language and a `playable` flag from `backend/src/games/hubEntry.js`), language switch re-draws the cards; 155 tests pass; checked in Chrome in Hebrew with the real backend (English not viewed). The Play button points at `setup.html`, which part 4 creates
- [x] 4. Admin setup screen: `frontend/setup.html` + `js/setup.js` (game language, length, adults, children with name / age / level, hint mode and limit; posts to `POST /api/sessions` and then goes to `play.html?session=…`, which part 5 creates); shared `js/api.js` and `js/languagePicker.js`. Viewed in Chrome in Hebrew; the Start button and the error paths were not clicked in a browser. No preset values for people: adults (at least 1) and number of children (0 allowed) are typed in, and each child gets name, age and level by hand (no auto-suggestion); a game with no children plays child-turn puzzles as group puzzles
- [ ] 5. Shared-screen client (state, countdown, child announcement, puzzle renderers, hints UI) – **drafted, not finished.** Written: `frontend/play.html`, `js/play.js` (joins the session over Socket.IO and draws each state), `js/socket.js`, `js/summary.js` (end-of-game score report and per-player stats), `js/puzzles/{registry,multipleChoice,textInput}.js`. Also changed on the backend: `gameSession.js`, `sessionService.js`, `server.js`, `setup.schema.json` with matching tests (159 pass). **Still to do:** (a) DONE: the missing `play.*`, `scene.*`, `summary.*` and `report.line.*` texts are now in `locales/he.json` and `en.json` (every key used in the code exists in both; wording not yet read on screen); (b) open the play screen in a browser against the real backend and play the sample game start to finish (nothing was tried yet; the files only pass a syntax check); (c) test Socket.IO with a real client; (d) check the countdown, child announcement, hint button and wrong-answer message; (e) check English and the reduced-motion setting.
- [ ] 6. Placeholder scene player and audio (skip, mute, reduced motion) – **drafted, not finished.** Written: `js/scenePlayer.js` (placeholder scene with a Skip button) and `js/audio.js` (mute switch). Still to do: wire the mute button into the page, check reduced-motion, and try them in a browser.

## Next session – start here
**Browser play-through of the play screen (Stage 3, parts 5-6) is still to do.** Start the backend (`npm start` in `backend/`, port 3000) and serve `frontend/` on port 5173 (e.g. `npx http-server -p 5173 -c-1 .`), open http://localhost:5173, create a game in the setup screen (try one child, 45 min) and play it from start to finish: start button, scene and Skip, a wrong answer, a hint, the child call, the countdown, the summary screen, mute. Then repeat in English. Fix whatever is broken or worded badly, then tick parts 5 and 6. After that: a real Socket.IO client test (needs approval for `socket.io-client` as a dev dependency) and the reduced-motion check.

## Housekeeping to do
- [x] Connect the folder to GitHub (`git init`, remote, first commit).
- [x] Update `CLAUDE.md` (`games/<id>/`, randomized children-only turns).
