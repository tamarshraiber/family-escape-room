# Family Escape Room – Instructions

Read `PROJECT_NOTES.md` first: it holds the goal, story, decisions and step plan. This file holds the rules for how the code is written. If the two conflict, ask the user.

## Architecture principles
- **Game = data pack.** All game content lives in `games/<id>/` (`manifest.json`, `story.json`, questions, assets). The engine never hard-codes game content (rides, characters, clues). The hub lists games from the manifests.
- **Puzzle = plugin.** Each puzzle type has a server validator and a client renderer, registered in a single registry. Adding a type means adding files and one registry entry, never editing the engine.
- **Server-authoritative state.** The server holds the game state and validates every answer. Clients only render and send intents. Correct answers never reach the browser. Game modes (shared screen, multiple computers, everyone-vs-everyone) are thin layers over the same engine and events.
- **Separate backend and frontend.** `backend/` (Node, deployed to Render) and `frontend/` (static, no framework or build step, deployed to Vercel) are independent apps that talk only through the HTTP API and Socket.IO. The frontend reads the backend URL from one config file. Backend CORS origins come from config, never code.
- **Many sessions at once.** Every game is its own session with its own id. No global game state.
- **Media is behind `mediaBaseUrl`.** Stories hold relative media paths only, so media can move to a CDN with a config change.
- **Child-key puzzles return a uniform "piece"** (digit/colour/word/symbol), so group puzzles never depend on a child's age or level.
- **Data, not code.** Questions, texts, timings and hint policies come from JSON or config files. No magic numbers or inline strings in logic.

## Code standards
- Plain JavaScript with ES modules and JSDoc types (no framework or TypeScript unless the user agrees).
- Small modules with one responsibility. Clear, consistent names. No duplicated logic: extract it.
- Keep config separate from logic. Handle errors explicitly. Validate input at the boundaries (socket events, JSON loading).
- Comments explain why, not what. Match the surrounding style.
- Keep dependencies minimal. Approved so far: `express`, `socket.io`, `ajv` (backend only).
- JSON data is validated with `ajv` against the schemas in `backend/schemas/`.

## Internationalization
- Hebrew (RTL) and English from day one. Every user-facing string goes through i18n (`locales/{he,en}.json` for the UI, `games/<id>/locales/` and `games/<id>/questions/` per language for game content). Each locale file declares its own name and text direction.
- Use RTL-safe CSS (logical properties such as `margin-inline-start`). Adding a language means adding a locale file, with no code changes.

## UX and accessibility
- Everything cinematic is skippable. Provide mute and reduced-motion support.
- Nothing scary. A child is never a blocker (hints, and an adult guides a stuck child; there is no fallback mechanism).
- One score for the whole family, with every amount in config and a fully itemized report (puzzle bonuses, time bonus, hint costs, per-minute overrun penalty). The score may go below zero.
- Child turns are children only and randomized (weighted to fewest turns, never the same child twice in a row), so nobody can predict their turn. Per-player stats feed the summary.

## Extensibility checklist
- **New puzzle type:** validator in `backend/src/puzzles/`, renderer in `frontend/js/puzzles/`, registry entry, tests, question schema if needed.
- **New ride or game:** data only, under `games/<id>/`.
- **New language:** locale file and question bank.
- **New game mode:** a new layer over the engine events. The engine stays unchanged.

## Testing
- Unit tests with `node --test` for the engine, puzzle validators and the child scheduler. Every new puzzle type ships with tests.
- Before calling something done, run the tests and play through the affected flow.

## Workflow
- Build step by step in the order given in `PROJECT_NOTES.md`.
- Ask before large structural changes or new dependencies.
- Do not invent undecided items (game length, per-stop puzzle list). Ask first.
- Update `PROJECT_NOTES.md` when a decision changes.
- Read `STEP.md` at the start of a session for the current stage; tick a stage when it is done.
- **Do nothing without the user's approval.** Propose first, wait for an explicit go-ahead before creating, editing or deleting files, installing packages, or committing/pushing. Questions and planning discussion are not a go-ahead to build.
- **The user is hands-on and must be able to explain the project.** For every file you create or change, give a one-to-two sentence plain-language explanation of what it contains and why it exists. Avoid jargon. Several files may be built together in one step.
- **Git:** commit and push to GitHub only when the user asks. Every commit gets a clear message that explains what changed and why (short summary line, then details if needed). Never push vague messages like "update" or "fix".
