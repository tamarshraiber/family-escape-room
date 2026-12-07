# Steps – start here

One-page summary and progress tracker. Details: `PLAN.md` (full plan), `PROJECT_NOTES.md` (decisions), `CLAUDE.md` (code rules). After finishing a stage, tick its box and update "Current stage".

## What we are building
An online family escape room (Hebrew RTL + English) with a **game-selection hub**. Game #1: **"The Bear Family at the Amusement Park"** – the lights go out, the rides stall, little Plaude vanishes. Players solve puzzles ride by ride (fixed order) so riders can get off, collect clues, open the secret control room and find Plaude. A "riders' wait" countdown is the computer opponent.
First mode: everyone vs. the computer on one shared screen (~15 adults + 5 children). Children get random-but-fair turns ("<Name>, the team needs you!") that supply a missing piece for group puzzles; adults are never in the turn order.
4 rides (carousel, bumper cars, roller coaster, ferris wheel), then the control room. Media (video clips, images) is supplied by the owner; placeholders until then.

## Current stage
**Stages 1-3 are done; Stages 5 (puzzle design) and 6 (real content) are in progress.**

**Session 2026-12-06, videos uploaded to Cloudinary (no code or story files changed):**
- **Uploaded and checked:** 9 of the 11 clips open at `https://res.cloudinary.com/hdpkbraw/video/upload/bear-family/<name>.mp4` (intro-park-1/2/3, intro-blackout, carousel, bumper-cars, roller-coaster, ferris-wheel, control-room). The owner first uploaded without the `bear-family/` prefix; she fixed the Public IDs and they now match `story.json`.
- **Not uploaded:** `control-room-departure` and `ending` (files exist in `images/media/bear-family/`; the owner may not use them). The player skips a clip that fails to load (`backdrop.js`), so the game still runs without them.
- **To connect (owner does it, not done yet unless she says so):** set `MEDIA_BASE_URL=https://res.cloudinary.com/hdpkbraw/video/upload` as an environment variable on Render (no code change; `default.json` stays `/media` for local play).
- **Blocker found by playing in headless Chrome:** NetFree blocks the clips. Partial (Range) requests, which a video player needs, return `418 Blocked by NetFree` for all 9; the intro clips and `control-room` are blocked even as full downloads, the four rides' clips only open as full downloads. Chrome shows `ERR_BLOCKED_BY_ORB`, so on the owner's network the scene shows a small NetFree player and no objects. The game code is fine (not a code bug). NetFree will not open the whole `res.cloudinary.com` domain. **Options:** ask NetFree per link; play locally with `node tools/dev.mjs` (clips from disk); play the live site outside NetFree; another host.
- **Idea, waiting for the owner's answer:** merge the four intro clips (or only the three `intro-park-*`) into one `intro.mp4`, change `story.json` intro media to one entry, upload as `bear-family/intro`. Fewer files to unblock. Not done.

**Session 2026-12-04 (later), committed and pushed:**
- **Child age:** the age box opens a scrolling list 3-10; ages outside 3-10 are refused on the setup screen (with the reason) and by the server. Committed and pushed (`2324e3b`).
- **Clips:** every clip shows and reads its text while it plays and moves on by itself when it ends (after the narrator); "skip" leaves at once; a missing clip keeps a continue button. Committed and pushed (`7c069b3`).
- **Park map (built, committed and pushed):** 🗺️ button → map with the stops, journey log, and solved stops opened again to look at (see PROJECT_NOTES "Park map"). Files: new `frontend/js/parkMap.js`, `frontend/css/map.css`, `backend/schemas/review-intent.schema.json`, `backend/test/parkMap.test.js`; changes in `gameSession.js` (stops' status, winning answers, `review()`), `sessionService.js`, `gameIntents.js`, `registerSockets.js`, `story.schema.json`, `story.json` (icons and places), `puzzles/scene.js` (look-only mode), `play.js`, `play.html`, `socket.js`, `toolbar.js`, locale files. 212 tests pass. Checked in headless Chrome: carousel solved → map (✓ / 📍 / 🔒, journey log) → carousel shown as won (11 objects, 5 notes, digit 7) → "we are here" returns to the game; phone size; no page errors. The control room's look-again card (not a scene) was checked by tests only. **Waiting for:** the owner's Leonardo map picture (then set `map.image` and move the x / y in `story.json`).

**PLAN5 (escape-room scenes), committed and pushed.** Bumper cars (`cars-scene`, digit 2: colour-stain chain on a colour pad, mirror that flips the wall writing, fuse, lamp board), roller coaster (`coaster-scene`, digit 4: torn note, track switches with a riding cart, dark tunnel with the flashlight) and ferris wheel (`wheel-scene`, digit 9: cubs on the cabins, two turning rings) are built as scenes and replace the old puzzles of those rides in `plan.json`. New: lock kinds `lights`, displays `rings` / `switches` / `seats` / `torn`, scene `dark`, `reward` (digit sent only after the win), `music`; frontend `js/puzzles/sceneLocks.js`, `css/scene.css`, `js/sounds.js`. 202 tests pass (7 new scene tests). **Not yet played in a browser** after these changes. **Owner's decisions (2026-12-03):** no yellow ribbons; the control room stays as it is; no bag that carries items between rides and no park map for now (focus on the puzzles; maybe a flashlight reused later). Carousel stays as it is.

**How-to-play window and hints (2026-12-03, committed and pushed as `1dc6804`):** 📖 button on every screen opens the instructions (scoring and hints with the real numbers from the config); hints section removed from setup (config `hints.defaultPolicy`: on request, 5); count boxes for adults/children with a white list that scrolls (6 rows). 205 tests pass; checked in headless Chrome. `PLAN1/2/4/5.pdf` stay out of git (only `PLAN3.pdf` is tracked).

**Narrator and read-along marker (2026-12-04, committed and pushed as `e909807`):**
- **What it does:** the browser's own voice (not recorded files) reads aloud (1) the bear's bubble in the scenes, (2) the story text of the cinematic moments (intro while the clips play; arrival at once; departure/ending when the text appears at the clip's end), (3) a child's call ("<name>, the team needs you!") and the child's question, about a second after the call chime. The word being read gets a **light purple background** (owner's choice; `--color-spoken` in `base.css`, drawn with the browser's highlight feature `::highlight(spoken)`, so the text is untouched). A voice that does not report words gets the whole sentence marked.
- **Behaviour:** the mute button silences it too; a new sentence stops the previous one; skipping a cinematic moment stops its reading; with no voice for the language nothing is read (never Hebrew in an English voice); emoji are not read. **Clips keep their own sound** (owner's choice); while the bear speaks, the clip's sound and the background music drop to 30% and come back after.
- **Settings:** each locale file has `"speech": { "lang", "rate", "pitch" }` (he-IL, rate 0.95); `locale.schema.json` accepts it (optional).
- **Files:** new `frontend/js/speech.js` (the voice) and `frontend/js/readAlong.js` (the marker); small changes in `backdrop.js`, `sounds.js`, `i18n.js`, `puzzles/scene.js`, `scenePlayer.js`, `puzzleCard.js`, `base.css`, `locales/*.json`. 207 tests pass (2 new).
- **Bug found and fixed before the commit:** a name clash in `scenePlayer.js` (`readAloud` used for both the function and a flag) crashed every cinematic moment before its clip started, so no clip played. Found by playing the real flow in headless Chrome (lobby → intro clips → carousel arrival → scene); after the fix all of it runs with no page errors. Lesson: play the real game flow, not only the new parts, before calling something done.
- **Known limit (found 2026-12-04):** Chrome refuses speech until someone has clicked the page (checked: before a click "not-allowed", after a click the he-IL voice "Microsoft Asaf" reads and reports each word). So the first text of a new page (the intro after setup, a scene's first sentence) can be silent. Chrome also starts a clip without sound if nobody has clicked yet (this was so before).
- **Proposed, waiting for the owner's go-ahead:** (1) a 🗣️ **auto-read button** in the toolbar of every screen (on: texts are read by themselves; off: no reading, music and effects stay; remembered like mute; Claude recommends on by default; the owner has not answered yet); (2) a text Chrome refused is kept and read at the first click on the page. Files: `toolbar.js`, `speech.js`, locale files.
- **Not yet heard by the owner in a real game.** The live site has the narrator once it updates from GitHub, but still no clips (see Cloudinary below).

**Session 2026-12-03 (later), nothing built:**
- **Longer story texts (proposed, not built):** Claude drafted a longer, story-like text for the how-to-play window and for each ride's arrival and departure (same clue cards and code digits). The owner said not to do it for now; it is not in the code. Ask before picking it up again.
- **Videos on the live site (older note; see "Session 2026-12-06" above for the current state):** the live site has no clips (media is git-ignored, so Render has none). The owner opened a free **Cloudinary** account, cloud name `hdpkbraw`, made a `bear-family` folder and uploaded at least one clip, still under its long original name. To finish: each clip's **Public ID** must be its `story.json` path without `.mp4` (e.g. `bear-family/carousel`; the Cloudinary folder is not part of the address), then set `mediaBaseUrl` in `backend/config/default.json` to `https://res.cloudinary.com/hdpkbraw/video/upload` (owner's approval first), check every clip's address, and push. To change a clip later: delete it and upload the new one under the same Public ID (it may take a while to show). NetFree may also block Cloudinary.

**Toolbar and language (2026-12-03):** every screen has the same buttons (home, mute, less motion, full screen; `js/toolbar.js`, `js/motion.js`); all language buttons removed (Hebrew only for now), the setup screen hides choices with one option; game length 45 minutes confirmed. Screens checked in headless Chrome (hub, setup, lobby); the buttons were not clicked there.

**Owner's review changes (2026-12-03), not played in a browser yet:**
- **Carousel:** tapping a horse shows only its saddle symbol, not the rider. A new 📜 riders' note (logic: שקדי in the middle, תותי between שוקו and שקדי, דבשי after שקדי and next to אגוזי, אגוזי at an end) tells who rides where; the key is under שוקו's horse only after the sign and the note are read. The music-box lid now asks: horse {c}, the rider between שוקו and שקדי, the horse of the key (still 🌸 ⭐ 🌙).
- **All combination boards** (carousel levers and music box, the cars' colour pad): any option can go into any slot in any order (pick a slot, then an option; tap a picked slot again to empty it), then a "נסו" button checks.
- **Bumper cars:** the operator's note looks like an old parchment scroll (new rule field `"paper": "scroll"`, on the picture and in the notebook). The riders' note in the carousel uses it too.
- **Control room:** the door has a picture clue over each wheel (moons in the dark, a melody, the sun over a cabin, the mirror), so the code is **4792** (no longer the ride order). The secret word ביחד was broken (its clues named old puzzles) and now has new clues from the scenes: תותי's cabin (2), cabins + תותי's horse (8+2), moons × {c} (4×2), the {b} lever's turn × {c} (2×2).
- 203 tests pass (1 new: scroll paper).

Earlier: the 4 real rides and the control room are playable in Hebrew with the owner's clips behind the puzzles (PLAN2 content, child-key pieces, ordering and dial puzzles, journey log). 174 tests pass; the whole game was played through in headless Chrome (desktop and phone sizes, skip, mute, reduced motion, missing files). **Run it locally:** `node tools/dev.mjs`, then open http://localhost:5173. **Pushed to GitHub; the cloud version is untested and has no clips.** The owner has not played this version yet. Earlier session note: the owner played the old sample game in the browser (Hebrew).

**Deployment (uploaded, not yet tested).** GitHub: `tamarshraiber/family-escape-room` (everything pushed). **Render (backend): created** as `family-escape-room` at https://family-escape-room.onrender.com (free tier, repo root as root directory, build `cd backend && npm install`, start `cd backend && npm start`). **Vercel (frontend): uploaded** as project `family-escape-room-frontend` (root directory `frontend`, preset Other, no build) at https://family-escape-room-frontend.vercel.app/ (team name `fnx-chatbot`, Hobby; auto-deploys on every push to `main`). `frontend/config.js` points at the Render URL (change it back to http://localhost:3000 for local work). **CORS:** no code change needed; the backend reads the `CORS_ORIGINS` env var, so on Render it must be set to `https://family-escape-room-frontend.vercel.app` (no trailing slash; it replaces the file's list). The owner was told to set it; confirm it is set. **Blocker:** NetFree blocks the sites. Both the frontend (`family-escape-room-frontend.vercel.app`) and the backend (`family-escape-room.onrender.com`) must be opened, because the browser calls the backend directly (HTTP and Socket.IO). The cloud version can only be tested after that (or from a phone on mobile data). Remaining: confirm `CORS_ORIGINS` on Render, get NetFree to open both sites, then play from a second device. Videos and images must NOT go to Vercel or GitHub (Vercel free has 100 GB/month transfer; a CDN or object store later, set through `mediaBaseUrl`; that will be a third domain for NetFree).

**Decisions this session:** Stage 4 is skipped (sample rides would be throwaway); the real rides and puzzles are designed in Stage 5 first, then built in Stage 6.

## Stages
- [x] **Stage 0 – Planning:** story, flow, pacing, children/turn rules, platform structure (`PLAN.md`, `PROJECT_NOTES.md`, `.gitignore`).
- [x] **Stage 1 – Foundation (rebuilt together):** separate `backend/` (Node ESM; express, socket.io, ajv) and `frontend/` (static), JSON schemas (manifest, story, questions, locale, config, piece), config loader with env overrides and validation, locale and game-pack loaders, CORS from config, i18n + RTL-safe CSS. 47 tests pass (`npm test` in `backend/`). The frontend page still needs a look in a browser (needs a sample game so the server can start; serve `frontend/` on port 5173).
- [x] **Stage 2 – Engine:** game-agnostic state machine, countdown, hints policy, family scoring with a full itemized report (puzzle bonus, time bonus, hint costs by hint number, overrun penalty per minute, may go negative), random-fair child scheduler (no fallback mechanism: an adult guides a stuck child), per-player stats, puzzle registry with 2 generic types (multiple choice, number/word input), `node --test` tests, headless simulated game.
- [x] **Stage 3 – Hub and client:** game-selection hub, admin setup screen, shared-screen client, child announcements, countdown/hint UI, placeholder scene player (skip, mute, reduced motion), audio module.
- [~] **Stage 4 – Sample content (skipped for now; folded into Stages 5-6):** 8 placeholder rides + control room finale so 45/60/90 → 4/6/8 rides play end to end; dummy second game proves the hub is data-driven.
- [~] **Stage 5 – Puzzle and level design (planning session):** real rides, puzzles per ride, difficulty by child level, child-key pieces, control-room code, clip shopping list; decide adults-count rules, Hebrew spelling of Plaude. *In progress: built from PLAN2; rides 3-4 and the control room await the owner's review.*
- [~] **Stage 6 – Real content:** implement the designed puzzles (new puzzle types as plugins), he/en texts and question banks, drop in the owner's clips. *In progress: Hebrew content and clips are in; English content, a control-room clip, difficulty / turn settings and cloud media storage are still open.*
- [ ] **Stage 7 – Summary and polish:** per-child and team summary, RTL/reduced-motion/mute/skip checks, mixed-age playtest.
- [ ] **Stage 8 – Deploy:** Render or Fly.io, play from a second device.
- [ ] **Later:** stages for multiple computers (room code), then everyone vs. everyone.

## Future features (not now)
- **English as a game language** (owner, 2026-12-03: postponed, it is a bigger job). Translate every scene, note and child question, and design English versions of the letter puzzles (the secret word ביחד, the bears' names). Then add `en` to the game's manifest; the setup screen shows the language choice again by itself once a game has more than one language (nice flag buttons were proposed for it).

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
- [x] 6. Scene player and audio (skip, mute, reduced motion): `js/scenePlayer.js`, `js/backdrop.js`, `js/audio.js`. Reduced motion checked with the real clips.

## Next session – start here
**Park map picture added (2026-12-07, not committed):** `images/map.jpg` copied to `images/media/bear-family/map.jpg`, set in `story.json` with the stops moved onto it (control room = the bottom-right pink tent). **Cloud:** upload it too, and note that a `MEDIA_BASE_URL` ending in `/video/upload` will not serve an image.

**Images on the live site (2026-12-07):** the map is uploaded to Cloudinary. Pictures use the optional `IMAGE_BASE_URL` (Render: `https://res.cloudinary.com/hdpkbraw/image/upload`); videos keep `MEDIA_BASE_URL`, which is already set on Render. The live site is open.

**Longer story texts (2026-12-07, approved by the owner and pushed):** all story texts rewritten as a children's story that matches the clips (same clue cards and digits); the daughter is לולה, the son טודלי, and Plaude is found asleep. The story card scrolls; after a clip, the game moves on by itself only if the narrator is still reading, otherwise a continue button waits.

**Story like a book (2026-12-07, pushed):** during clips the text has no card; one short paragraph at a time sits at the bottom of the picture (`js/storyLines.js`), following the narrator, or turning at a reading pace; a tap turns it.

**Instructions and sound buttons (2026-12-07, not committed):** the how-to-play window opens by itself in the lobby before a game; music (with effects and clip sound) and the narrator have separate toolbar buttons.

**One intro clip (2026-12-07, not committed):** the intro is now `bear-family/intro-park.mp4` (33 s). Upload it to Cloudinary before pushing. Story text length is under review.

**Music files (2026-12-07, not committed):** `music/happy.mp3` (story moments, lobby, summary) and `music/background.mp3` (puzzles), set in `story.json` → `music`; they replace the synthesized tunes. Upload to Cloudinary as `bear-family/music/happy` and `bear-family/music/background`.

**Park map:** the owner opens it in a real game (restart `node tools/dev.mjs` first) and gives feedback; when the Leonardo map picture is ready, put it in `story.json` → `map.image` and move each stop's x / y onto it.

**Then: the owner's answer on the 🗣️ auto-read button and the "read at the first click" fix** (see "Narrator and read-along marker" above); build only after a go-ahead. Then the owner listens to the narrator and the purple marker in a real game (`node tools/dev.mjs`, intro → a scene → a child's turn).

**Play-test the carousel changes, the free-order combination boards, the scroll note, the new control room** and **the three new PLAN5 scenes** (bumper cars, roller coaster, ferris wheel) in the browser (restart `node tools/dev.mjs` first), fix what breaks, then the owner plays them and gives feedback. Then commit (only when the owner asks).

Owner plays the new version (`node tools/dev.mjs`) and reviews the puzzles, especially the roller coaster, ferris wheel and control room. Then decide: English puzzles, number of minutes, difficulty and free hints, 2 or 3 child turns, flat hint cost, control-room clip, the longer story texts. **Clips in the cloud:** finish the Cloudinary setup once all clips exist (see "Session 2026-12-03 (later)" above); until then the deployed game shows the painted sky. **In parallel, finish the deploy** once NetFree opens the sites: confirm `CORS_ORIGINS` on Render, then test from a phone.

## Housekeeping to do
- [x] Connect the folder to GitHub (`git init`, remote, first commit).
- [x] Update `CLAUDE.md` (`games/<id>/`, randomized children-only turns).
