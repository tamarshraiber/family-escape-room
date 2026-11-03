# Family Escape Room – Instructions

Read `PROJECT_NOTES.md` first: it holds the goal, story, decisions and step plan. This file holds the rules for how the code is written. If the two conflict, ask the user.

## Architecture principles
- **Story = data pack.** All story content lives in `stories/<name>/story.json` and its assets. The engine never hard-codes story content (stops, characters, clues).
- **Puzzle = plugin.** Each puzzle type has a server validator and a client renderer, registered in a single registry. Adding a type means adding files and one registry entry, never editing the engine.
- **Server-authoritative state.** The server holds the game state and validates every answer. Clients only render and send intents. Game modes (shared screen, multiple computers, everyone-vs-everyone) are thin layers over the same engine and events.
- **Child-key puzzles return a uniform "piece"** (digit/colour/word/symbol), so group puzzles never depend on a child's age or level.
- **Data, not code.** Questions, texts, timings and hint policies come from JSON or config files. No magic numbers or inline strings in logic.

## Code standards
- Plain JavaScript with ES modules and JSDoc types (no framework or TypeScript unless the user agrees).
- Small modules with one responsibility. Clear, consistent names. No duplicated logic: extract it.
- Keep config separate from logic. Handle errors explicitly. Validate input at the boundaries (socket events, JSON loading).
- Comments explain why, not what. Match the surrounding style.
- Keep dependencies minimal.

## Internationalization
- Hebrew (RTL) and English from day one. Every user-facing string goes through i18n (`locales/{he,en}.json`, question banks per language).
- Use RTL-safe CSS (logical properties such as `margin-inline-start`). Adding a language means adding a locale file, with no code changes.

## UX and accessibility
- Everything cinematic is skippable. Provide mute and reduced-motion support.
- Nothing scary. A child is never a blocker (hints, family help, fallback with a small time penalty).
- Round-robin child scheduling so everyone gets turns. Per-player stats feed the summary.

## Extensibility checklist
- **New puzzle type:** validator in `server/puzzles/`, renderer in `public/js/puzzles/`, registry entry, tests, question schema if needed.
- **New stop or story:** data only, under `stories/<name>/`.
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
