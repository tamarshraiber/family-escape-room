# Steps – start here

One-page summary and progress tracker. Details: `PLAN.md` (full plan), `PROJECT_NOTES.md` (decisions), `CLAUDE.md` (code rules). After finishing a stage, tick its box and update "Current stage".

## What we are building
An online family escape room (Hebrew RTL + English) with a **game-selection hub**. Game #1: **"The Bear Family at the Amusement Park"** – the lights go out, the rides stall, little Plaude vanishes. Players solve puzzles ride by ride (fixed order) so riders can get off, collect clues, open the secret control room and find Plaude. A "riders' wait" countdown is the computer opponent.
First mode: everyone vs. the computer on one shared screen (~15 adults + 5 children). Children get random-but-fair turns ("<Name>, the team needs you!") that supply a missing piece for group puzzles; adults are never in the turn order.
Game length 45/60/90 min = 4/6/8 rides. Media (video clips, images) is supplied by the owner; placeholders until then.

## Current stage
**Stages 1 (foundation) and 2 (engine) are done. Stage 3 (hub and client) is nearly done: parts 1-5 are done (160 tests pass), part 6 (scene player and audio) is open only for the reduced-motion check, which needs real clips.** The owner played the sample game in the browser (Hebrew): hub, setup, play screen, child call, summary. Changes made this session after play-testing: a 90-minute option (still only 2 placeholder rides), a clear message for a fractional child age, the "who is answering" field removed (the team answers as a whole; a child's turn credits that child; adults appear as one line in the summary), and the "<Name>, the team needs you!" call is now a simple banner (final design later). There is no sound at all yet (no narration, effects or music); only the owner's clips would play sound, and the mute button is wired.

**Deployment (uploaded, not yet tested).** GitHub: `tamarshraiber/family-escape-room` (everything pushed). **Render (backend): created** as `family-escape-room` at https://family-escape-room.onrender.com (free tier, repo root as root directory, build `cd backend && npm install`, start `cd backend && npm start`). **Vercel (frontend): uploaded** as project `family-escape-room-frontend` (root directory `frontend`, preset Other, no build) at https://family-escape-room-frontend.vercel.app/ (team name `fnx-chatbot`, Hobby; auto-deploys on every push to `main`). `frontend/config.js` points at the Render URL (change it back to http://localhost:3000 for local work). **CORS:** no code change needed; the backend reads the `CORS_ORIGINS` env var, so on Render it must be set to `https://family-escape-room-frontend.vercel.app` (no trailing slash; it replaces the file's list). The owner was told to set it; confirm it is set. **Blocker:** NetFree blocks the sites. Both the frontend (`family-escape-room-frontend.vercel.app`) and the backend (`family-escape-room.onrender.com`) must be opened, because the browser calls the backend directly (HTTP and Socket.IO). The cloud version can only be tested after that (or from a phone on mobile data). Remaining: confirm `CORS_ORIGINS` on Render, get NetFree to open both sites, then play from a second device. Videos and images must NOT go to Vercel or GitHub (Vercel free has 100 GB/month transfer; a CDN or object store later, set through `mediaBaseUrl`; that will be a third domain for NetFree).

**Decisions this session:** Stage 4 is skipped (sample rides would be throwaway); the real rides and puzzles are designed in Stage 5 first, then built in Stage 6.

## Stages
- [x] **Stage 0 – Planning:** story, flow, pacing, children/turn rules, platform structure (`PLAN.md`, `PROJECT_NOTES.md`, `.gitignore`).
- [x] **Stage 1 – Foundation (rebuilt together):** separate `backend/` (Node ESM; express, socket.io, ajv) and `frontend/` (static), JSON schemas (manifest, story, questions, locale, config, piece), config loader with env overrides and validation, locale and game-pack loaders, CORS from config, i18n + RTL-safe CSS. 47 tests pass (`npm test` in `backend/`). The frontend page still needs a look in a browser (needs a sample game so the server can start; serve `frontend/` on port 5173).
- [x] **Stage 2 – Engine:** game-agnostic state machine, countdown, hints policy, family scoring with a full itemized report (puzzle bonus, time bonus, hint costs by hint number, overrun penalty per minute, may go negative), random-fair child scheduler (no fallback mechanism: an adult guides a stuck child), per-player stats, puzzle registry with 2 generic types (multiple choice, number/word input), `node --test` tests, headless simulated game.
- [ ] **Stage 3 – Hub and client:** game-selection hub, admin setup screen, shared-screen client, child announcements, countdown/hint UI, placeholder scene player (skip, mute, reduced motion), audio module.
- [~] **Stage 4 – Sample content (skipped for now; folded into Stages 5-6):** 8 placeholder rides + control room finale so 45/60/90 → 4/6/8 rides play end to end; dummy second game proves the hub is data-driven.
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
- [x] 5. Shared-screen client (state, countdown, child announcement, puzzle renderers, hints UI): `frontend/play.html`, `js/play.js`, `js/socket.js`, `js/summary.js`, `js/puzzles/{registry,multipleChoice,textInput}.js`, plus backend changes in `gameSession.js`, `sessionService.js`, `server.js`. Played through in a browser by the owner (Hebrew); bugs found later get fixed then. The team answers as a whole (no "who is answering" field): a child's turn credits that child, adults appear as one line in the summary. The "<Name>, the team needs you!" call is a simple banner (final design later). **Still open:** a real Socket.IO client test (needs approval for `socket.io-client` as a dev dependency), and English was not re-checked in the browser.
- [ ] 6. Placeholder scene player and audio (skip, mute, reduced motion): `js/scenePlayer.js` (placeholder scene with a Skip button) and `js/audio.js` (mute switch, already wired to the button in `play.html`). There is no sound at all yet (no narration, effects or music; only the owner's clips would play sound), so the mute button has nothing to silence for now. **Still to do:** check reduced-motion once real clips exist.

## Next session – start here
**Stage 5, a planning session (no code):** decide the 8 rides and their order, the puzzles in each ride (types, difficulty by child level), child-key pieces, the control-room code and finale, the no-children variant, whether many adults change the puzzles, the clip shopping list, and the Hebrew spelling of Plaude. Ask the user, propose options, do not invent. **In parallel, finish the deploy** once NetFree opens the sites: confirm `CORS_ORIGINS` on Render, then test from a phone. Still open from Stage 3: a real Socket.IO client test (ask first about `socket.io-client`), an English check in the browser, the reduced-motion check when clips exist. Narration or sound effects are not in the plan yet; decide later.

## Housekeeping to do
- [x] Connect the folder to GitHub (`git init`, remote, first commit).
- [x] Update `CLAUDE.md` (`games/<id>/`, randomized children-only turns).
