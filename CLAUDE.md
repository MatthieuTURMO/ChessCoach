# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ChessCoach is a fully local web app (no backend) to play Stockfish, explore variations and analyse finished Chess.com games. `README.md` (French) documents user-facing behaviour, tuning files and how to add an opening sheet; keep it in sync with changes.

## Commands

```
npm run dev          # http://localhost:5173
npm test             # all Vitest tests (Node environment, no DOM)
npm test -- tests/openings.test.ts                 # one file
npm test -- tests/openings.test.ts -t "roque"      # one test by name
npm run typecheck    # tsc --noEmit
npm run build        # typecheck + static site in dist/
```

There is no linter. All scripts go through `scripts/run.cjs`, which finds the Node 24 installed by fnm (`.node-version`) even when the terminal's default Node is much older. That launcher and `scripts/copy-engine.cjs` must stay compatible with Node 10 (CommonJS, plain syntax). `predev`/`prebuild` copy the Stockfish files from `node_modules` to the git-ignored `public/engine/`.

Every push to `main` runs `.github/workflows/deploy.yml` (tests, build, GitHub Pages deployment). The built site uses relative paths (`base: './'`), so runtime assets must be loaded through `import.meta.env.BASE_URL`, never from `/`.

Vite refuses to start a second dev server for this project: the user often has one running on 5173.

## Conventions

- UI text, comments, test names and commit messages are in French. UI strings live in `src/i18n/fr.ts` and explanation sentences in `src/i18n/explain.fr.ts`; use `t(key, params)`, which supports `{count|singulier|pluriel}`.
- Moves are stored as standard UCI (castling is `e1g1`) and English SAN. Translate SAN only for display, with `localizeSan`.
- Thresholds and tunable values belong in `src/config/`, not inline.
- No chess or business logic in React components.
- Before every commit, stage the files, run the `secret-guard` subagent (`.claude/agents/secret-guard.md`) and commit only if it answers VALIDÉ. The git `pre-commit` hook (`.githooks/`, enabled by `npm install`) and a Claude Code `PreToolUse` hook also run `scripts/check-secrets.cjs`; never bypass them with `--no-verify`. That script must stay compatible with Node 10.
- The project is developed in phases, one commit each, and the user approves each phase before it starts. The current phase is stated at the top of `README.md`.

## Privacy and fair-play constraints

- Nothing may be sent to a third party except: the Chess.com public API, a Lichess export the user explicitly triggers, opt-in Lichess masters statistics (off by default), and a possible future opt-in LLM whose key stays local.
- Only finished games are analysed. During an unfinished `normal` game, no evaluation, hint, theory or opening sheet may be shown, only the opening name. `canAnalyze(game)` in `gameStore` is the gate.

## Architecture

Pure layers (`domain`, `analysis`, `explain`, `report`, `openings`, `chesscom`, `lichess`, `engine`) do not import from `stores` or `ui`. Zustand stores in `src/stores/` connect them to IndexedDB, workers and React.

**Move tree** (`src/domain/tree/`). Every game is an immutable `GameTree`; operations return a new tree. Two notions must not be confused: `children[0]` is the main line, while `origin: 'game' | 'user'` says whether a move was really played. Promoting a variation changes the first, never the second. Use `gameLine()` for the played game and `lineEnd()` for the main line. Reports and opening detection of a game rely on `gameLine()`.

**State split.** `boardStore` owns the displayed tree, the current node and undo/redo, and knows no game rules. `gameStore` owns the game against the bot (mode, clock, result) and drives `boardStore`. `game === null` means a free or imported board. `library.ts` subscribes to both for autosave, with a synchronous `localStorage` backup on page close.

**Engines.** `UciEngine` serialises searches over an `EngineTransport` and waits for the `bestmove` of a cancelled search, so late answers are never attributed to another position. The bot, the live analysis and the full-game reports use separate workers, so analysis never affects the bot's strength. `AnalysisQueue` deduplicates requests, preempts by priority and is cancelled through `AbortSignal`. Reports run several queues in parallel, created and disposed by `reportStore`, with the same limits as per-move feedback so that verdicts agree.

**Position keys.** `positionKey` (FEN without counters) indexes evaluations in memory and in the Dexie cache. `bookKey` also drops the en passant square and is only for opening recognition. The cache key includes `ANALYSIS_ENGINE_ID`, so changing the engine or the number of lines triggers re-evaluation.

**From evaluation to feedback.** `analysis/classify.ts` turns win-probability loss (Lichess formula, not raw centipawns) into a verdict. `explain/heuristicProvider.ts` then compares the played and best lines using `tactics.ts` and `positional.ts`. It must only state what the engine line or the board confirms; when nothing is certain it says so. Other explanation sources implement `ExplanationProvider`. `report/report.ts` reuses both for whole games.

**Progress.** `progress/progress.ts` is a pure layer too: statistics over `AnalyzedGame`s, which `progressStore` joins at read time from `reports`, `games` and the Chess.com tables (reports do not store the user's side). `exerciseStore` judges exercise moves with `classifyMove`, with its own engine.

**Openings.** `openings/book.ts` builds a position-indexed book at runtime from the raw Lichess TSV files (do not edit them), loaded lazily and in slices by `openingStore`. Names stay in English internally (storage, sheet matching) and are translated for display by `names.fr.ts`. Sheets are Markdown files in `src/openings/ideas/`; tests check their opening names and that every move line is legal.

**Persistence** (`src/db/database.ts`). Schema changes need a new `this.version(n)`; never alter an existing one. Imported Chess.com games use the id `chesscom:<uuid>` in `games` and `reports`, and their PGNs are stored apart from the list entries.

**Testing.** Stores are built by factories (`createGameStore(bot, now)`, `createAnalysisStore(queue)`, `createReportStore(evaluators, now)`, `createChesscomStore(api, now)`), so tests inject fakes instead of workers, the network or the clock. IndexedDB is provided by `fake-indexeddb`.
