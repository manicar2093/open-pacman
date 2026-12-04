# AGENTS.md

Pac-Man clone in vanilla JS/HTML/CSS drawn on a `<canvas>`. No bundler, package manager, build step, tests, lint, or CI. The repo's stated purpose is to practice spec-driven development (see below).

## Run / verify

- Open `src/index.html` directly in a browser (file:// works — no server required), or serve `src/` with any static server.
- Verification is manual: no console errors and the game is playable (arrow keys, eat all dots).
- There is no `npm test`, lint, or typecheck. Don't invent or look for such commands.

## Architecture

- `src/index.html` loads four plain scripts **in order**: `maze.js` → `game.js` → `render.js` → `main.js`. There are no ES modules; cross-file APIs are `window.*` globals (`MAZE`, `createGame`, `update`, `draw`, …). When adding a file, add its `<script>` tag in the right spot in `index.html`.
- Layering: `maze.js` static maze data → `game.js` state and rules → `render.js` canvas drawing → `main.js` game loop, keyboard, and overlay screens.
- `MAZE` is pristine shared data; `createGame()` copies it into `game.grid`, the only copy that gets mutated (dots eaten). Never write to `MAZE`.
- The maze must stay 28 chars wide × 31 rows (canvas is fixed at 560×620 px = TILE 20). Tile legend: `#` wall, `.` dot, ` ` empty, `-` ghost-pen door (blocks Pac-Man, not ghosts). Row 14 is the wrap-around tunnel.

## Spec-driven workflow

- Features are designed with the `/spec` skill (`.agents/skills/spec/SKILL.md`, pinned in `skills-lock.json`) **before** any code is written. Spec structure follows `.agents/skills/spec/template.md`.
- Specs live in `specs/NN-slug.md`, numbered sequentially from the highest existing (`01-` if none yet), saved as `Draft`. Never mark a spec `Approved` yourself — the user does that after review.
- Implementation of an approved spec is driven by the companion `/spec-impl` command from the same skill set (not pinned in this repo). Its behavior is controlled by `specs/.spec-config.yml`, which `/spec` seeds on first use; leave it untouched if it already exists.

## Conventions

- README, code comments, and in-game text are in Spanish. Write specs in the language of the user's prompt, matching existing specs if any.
- Commits follow conventional-commit style (`feat:`, `chore:`).
