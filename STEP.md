# Steps – start here

One-page summary and progress tracker. Details: `PLAN.md` (full plan), `PROJECT_NOTES.md` (decisions), `CLAUDE.md` (code rules). After finishing a stage, tick its box and update "Current stage".

## What we are building
An online family escape room (Hebrew RTL + English) with a **game-selection hub**. Game #1: **"The Bear Family at the Amusement Park"** – the lights go out, the rides stall, little Plaude vanishes. Players solve puzzles ride by ride (fixed order) so riders can get off, collect clues, open the secret control room and find Plaude. A "riders' wait" countdown is the computer opponent.
First mode: everyone vs. the computer on one shared screen (~15 adults + 5 children). Children get random-but-fair turns ("<Name>, the team needs you!") that supply a missing piece for group puzzles; adults are never in the turn order.
Game length 45/60/90 min = 4/6/8 rides. Media (video clips, images) is supplied by the owner; placeholders until then.

## Current stage
**Code deleted at the user's request (the old Stage 1 code remains in git history, commit a3655f4). Stage 1 is being rebuilt together, one file at a time, with a short plain explanation per file. Backend code is rebuilt; tests, language files and frontend remain (see the checklist below).** Planned layout: separate `backend/` (Render) and `frontend/` (Vercel), `ajv` for validation, media behind `mediaBaseUrl`, session-based games. Git: local repo exists, nothing committed from Stage 1 yet; GitHub remote still to be confirmed.

## Stages
- [x] **Stage 0 – Planning:** story, flow, pacing, children/turn rules, platform structure (`PLAN.md`, `PROJECT_NOTES.md`, `.gitignore`).
- [ ] **Stage 1 – Foundation (being rebuilt together; previous version deleted):** separate `backend/` (Node ESM; express, socket.io, ajv) and `frontend/` (static), JSON schemas (manifest, story, questions, locale, config, piece), config loader with env overrides and validation, locale and game-pack loaders, CORS from config, i18n + RTL-safe CSS. 27 tests pass; server endpoints checked by hand. The frontend page itself still needs a look in a browser (run backend, serve `frontend/` on port 5173).
- [ ] **Stage 2 – Engine:** game-agnostic state machine, countdown, hints policy, random-fair child scheduler with fallback/penalty, per-player stats, puzzle registry with 2 generic types (multiple choice, number/word input), `node --test` tests, headless simulated game.
- [ ] **Stage 3 – Hub and client:** game-selection hub, admin setup screen, shared-screen client, child announcements, countdown/hint UI, placeholder scene player (skip, mute, reduced motion), audio module.
- [ ] **Stage 4 – Sample content:** 8 placeholder rides + control room finale so 45/60/90 → 4/6/8 rides play end to end; dummy second game proves the hub is data-driven.
- [ ] **Stage 5 – Puzzle and level design (planning session):** real rides, puzzles per ride, difficulty by child level, child-key pieces, control-room code, clip shopping list; decide timeout behaviour, adults-count rules, Hebrew spelling of Plaude.
- [ ] **Stage 6 – Real content:** implement the designed puzzles (new puzzle types as plugins), he/en texts and question banks, drop in the owner's clips.
- [ ] **Stage 7 – Summary and polish:** per-child and team summary, RTL/reduced-motion/mute/skip checks, mixed-age playtest.
- [ ] **Stage 8 – Deploy:** Render or Fly.io, play from a second device.
- [ ] **Later:** stages for multiple computers (room code), then everyone vs. everyone.

## Stage 1 rebuild – file checklist
Built together, one file at a time, each explained in plain words.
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
- [ ] `backend/test/` – `helpers.js`, `config`, `validator`, `gamePack`, `i18n`, `app` tests
- [ ] `locales/he.json`, `locales/en.json` – UI texts (the server cannot start without them)
- [ ] `frontend/` – `config.js`, `js/i18n.js`, `css/base.css`, `index.html`

## Housekeeping to do
- [ ] Connect the folder to GitHub (`git init`, remote, first commit).
- [x] Update `CLAUDE.md` (`games/<id>/`, randomized children-only turns).
