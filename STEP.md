# Steps – start here

One-page summary and progress tracker. Details: `PLAN.md` (full plan), `PROJECT_NOTES.md` (decisions), `CLAUDE.md` (code rules). After finishing a stage, tick its box and update "Current stage".

## What we are building
An online family escape room (Hebrew RTL + English) with a **game-selection hub**. Game #1: **"The Bear Family at the Amusement Park"** – the lights go out, the rides stall, little Plaude vanishes. Players solve puzzles ride by ride (fixed order) so riders can get off, collect clues, open the secret control room and find Plaude. A "riders' wait" countdown is the computer opponent.
First mode: everyone vs. the computer on one shared screen (~15 adults + 5 children). Children get random-but-fair turns ("<Name>, the team needs you!") that supply a missing piece for group puzzles; adults are never in the turn order.
Game length 45/60/90 min = 4/6/8 rides. Media (video clips, images) is supplied by the owner; placeholders until then.

## Current stage
**Stage 1 (foundation) is done; Stage 2 (engine) is agreed and scoring decisions are recorded in `PROJECT_NOTES.md`, waiting for the go-ahead to start building.** It was rebuilt together after the first version was deleted at the user's request (old code stays in git history, commit a3655f4). Layout: separate `backend/` (Render) and `frontend/` (Vercel), `ajv` for validation, media behind `mediaBaseUrl`, session-based games. Git: everything is committed and pushed to GitHub (`tamarshraiber/family-escape-room`). Open points: no `games/` folder with a sample game yet (the real server cannot start without it; planned for Stage 4), and the frontend page has not been viewed in a browser yet.

## Stages
- [x] **Stage 0 – Planning:** story, flow, pacing, children/turn rules, platform structure (`PLAN.md`, `PROJECT_NOTES.md`, `.gitignore`).
- [x] **Stage 1 – Foundation (rebuilt together):** separate `backend/` (Node ESM; express, socket.io, ajv) and `frontend/` (static), JSON schemas (manifest, story, questions, locale, config, piece), config loader with env overrides and validation, locale and game-pack loaders, CORS from config, i18n + RTL-safe CSS. 47 tests pass (`npm test` in `backend/`). The frontend page still needs a look in a browser (needs a sample game so the server can start; serve `frontend/` on port 5173).
- [ ] **Stage 2 – Engine:** game-agnostic state machine, countdown, hints policy, family scoring with a full itemized report (puzzle bonus, time bonus, hint costs by hint number, overrun penalty per minute, may go negative), random-fair child scheduler (no fallback mechanism: an adult guides a stuck child), per-player stats, puzzle registry with 2 generic types (multiple choice, number/word input), `node --test` tests, headless simulated game.
- [ ] **Stage 3 – Hub and client:** game-selection hub, admin setup screen, shared-screen client, child announcements, countdown/hint UI, placeholder scene player (skip, mute, reduced motion), audio module.
- [ ] **Stage 4 – Sample content:** 8 placeholder rides + control room finale so 45/60/90 → 4/6/8 rides play end to end; dummy second game proves the hub is data-driven.
- [ ] **Stage 5 – Puzzle and level design (planning session):** real rides, puzzles per ride, difficulty by child level, child-key pieces, control-room code, clip shopping list; decide timeout behaviour, adults-count rules, Hebrew spelling of Plaude.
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

## Housekeeping to do
- [x] Connect the folder to GitHub (`git init`, remote, first commit).
- [x] Update `CLAUDE.md` (`games/<id>/`, randomized children-only turns).
