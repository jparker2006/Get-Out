# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo layout

Two top-level apps:

- `backend/` — FastAPI + Anthropic SDK + pydantic. Orchestrates a designer crew that generates a puzzle and three player agents that try to solve it; emits typed events.
- `frontend/` — Next.js 15 App Router (client-only pages) + Tailwind + framer-motion. Renders runs as a 4-panel illustrated map, live or replay.

Both halves talk through one event stream. The shape and lifecycle of that stream is the load-bearing thing to understand.

## Commands

Backend (from `backend/`):

```bash
python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cp .env.example .env       # ANTHROPIC_API_KEY=..., ANTHROPIC_MODEL=claude-sonnet-4-6
uvicorn app.main:app --reload --port 8000
pytest                                                  # all tests
pytest tests/test_referee.py::test_combine_reveals_created_product   # single test
```

Frontend (from `frontend/`):

```bash
npm install
npm run dev                # default port 3000; CORS in backend allows 3000 + 3001
npx tsc --noEmit           # type-check (DO NOT use next build; see Gotchas)
```

Fast iteration without real LLM calls:

- `GET_OUT_USE_FIXTURE=1` on the backend, or post `{ "model": "fixture", ... }` to `POST /runs` — loads `backend/app/fixtures/key_chest_puzzle.json`.
- `GET_OUT_SCRIPTED_RUNTIME=1` makes the runtime loop use a scripted solve path instead of calling player LLMs (fixture mode implies this too).

## Backend architecture

A run has two phases, both driven from `app/runs.py:orchestrate_run`:

1. **Designer pipeline** (`app/designer/pipeline.py`) chains five agents in `app/agents/`:
   `Architect → Worldsmith → Partitioner → Adversary → Editor` → `PuzzleSpec`. Retries the whole chain up to 2× on validation errors. Each phase emits `designer_phase` + `designer_message` events.

2. **Runtime loop** (`app/runtime/loop.py`) takes turns through the three `Player` agents (`app/agents/player.py`). Each turn:
   - `MessageBus` (`app/runtime/comms.py`) assembles per-agent context (public chat + that agent's DMs only)
   - `Player` returns a `PlayerDecision`
   - `Referee` (`app/runtime/referee.py`) validates allowed verbs from `AgentView.allowed_action_types`, applies the change to `WorldState`, emits `action_result` + `world_update`
   - Verbs: `examine`, `move`, `use`, `combine`, `unlock`, `give`, `say` — each has a `_handle_*` method on `Referee`.

Critical invariants (do not silently break these; the frontend reducer + filter depend on them):

- **Visibility (`comms.py:ALWAYS_VISIBLE_PROPERTY_KEYS = {locked, portable, hidden, held_by}`)** — these object properties are always visible on objects an agent can see. All other properties hide behind `<examine to reveal>` until the agent examines the object. `world.revealed_properties[agent_id]` accumulates entries either as bare object IDs (visibility unlock) or `"oid.key"` (property reveal).
- **Held objects' `location_id` follows the carrier** (see `_handle_move`/`_handle_give`). A held item's `properties.held_by = agent_id`.
- **`move <room>` vs `move <object>`** are the same verb dispatched on whether `targets[0]` resolves to a `Location` or an `Object` — picking up / dropping items is `move <object_id>`.

Events (`app/schemas/events.py:EventType`) are persisted to `runs/{run_id}/trace.jsonl` and broadcast over SSE via `EventBroadcaster` (`app/events.py`). Live clients subscribe; replay clients re-read the file. The SSE endpoint (`GET /runs/{id}/events?last_seq=N`) replays everything past `N` before falling through to live broadcast — used to resume after a dropped connection.

`RunStore` (`app/runs.py`) is the only file I/O; each run dir holds `config.json`, `puzzle.json`, `trace.jsonl`, `analyst.md`. Override the root with `GET_OUT_RUNS_DIR`.

## Frontend architecture

All routes under `app/` are `"use client"` — the entire app is a SPA wrapped in Next routing.

Event stream:

- `lib/sse.ts:useSSE(runId)` — single source of truth for events + connection status. Re-subscribes on `runId` change; sends `last_seq` from a ref so re-mounts don't replay.
- `lib/sse.ts:fetchRun(runId)` — one-shot JSON of `{ config, puzzle, events, analyst }` for replay mode.

Visual playback (`lib/visual/` + `components/visual/`):

- `reducer.ts:reduce(events, cursor)` folds events into a god-mode `VisualState` (rooms, objects with `iconKind` + `heldBy`, agents, chat, turn, outcome). It walks back to the most recent `world_update`/`runtime_started` snapshot, then replays chat from event 0 → cursor. Idempotent; safe to call on any cursor.
- `filter.ts:filterForViewer(godState, viewer, rawWorld, rawPuzzle)` is the single place visibility rules live. God short-circuits to identity; agent views dim rooms outside `agent.visible_location_ids`. (Object/agent visibility filtering is partial — see "Known limits" below.)
- `useLiveVisualState(runId)` and `useReplayVisualState(events)` both return `{ state, cue, cueSeq, status?, instant?, controls?, events }`. The hooks differ in cursor management: live = always at end; replay = `setInterval(750/speed)` advance with play/pause/step/scrub.
- `cuesFromEvent(event, prevState)` produces a one-shot `AnimationCue` per advance (move, pickup, give, examine, combine, unlock, use-door, say-public, say-dm). Only fires on **single-step forward advances**; bulk loads and scrub jumps set `instant=true` so transitions collapse to `duration: 0`.
- `VisualStage` runs `filterForViewer` once per viewer (memoized), then renders 4× `RoomMap` on desktop or a tab strip with a single `RoomMap` below the `md` breakpoint. `useActiveBubbles` watches for `say-*` cues and timeouts them after 3500ms.
- `RoomMap` is the rendering primitive. **Filtered state in** — it knows nothing about visibility rules. Computes per-render position maps for agents + objects. Animation strategy:
  - Agents wrapped in `motion.g animate={{x, y}}` for room-to-room glide.
  - Objects rendered at the top SVG level (not nested in avatars) so they have stable React keys across pickup/give → `animate={{x, y, opacity}}` tweens them between room slots and avatar hand slots. (We can't use Framer `layoutId` because Framer's layout animations don't support SVG.)
  - Objects wrapped in `AnimatePresence initial={false}` so combine products pop in and combine inputs fade-toward-actor on exit.
  - Cue overlays (yellow flash on combine/unlock target, lock detach on unlock, tool fly on use-door) render as one-shot `motion.g` keyed on `cueSeq`.

Known limits (not bugs):

- The filter only fully handles **rooms**. Per-object visibility (omit invisible objects, `<examine to reveal>` masking) and per-agent visibility (only show co-located agents) are not yet implemented in `filter.ts` — all objects/agents currently render in all panels. The reducer carries the data; the filter just doesn't use it yet.
- Speech bubbles **do** filter (DMs only visible to god/sender/recipient — see `RoomMap.viewerCanSee`).

## Gotchas

- **Don't run `next build` for type checks.** It writes partial production artifacts into `.next/` and any failure leaves a stale `routes-manifest.json` that breaks subsequent `next dev` with a 500 on every route. There's a pre-existing TS narrowing bug in `lib/exportRun.ts:29-30` that triggers this. Use `npx tsc --noEmit` instead. If you accidentally bork `.next/`, `rm -rf frontend/.next` and restart dev.
- **`next lint` is unconfigured** and prompts interactively on first run; doesn't work in this harness. Use `tsc` for static checks.
- **Frontend has no `.gitignore`.** The root `.gitignore` covers `.next/` and `node_modules/`, but tsbuildinfo / next-generated files in `frontend/` aren't all caught. Don't stage them on commit.
- **Backend CORS is hardcoded** in `app/main.py` to `localhost:3000` and `localhost:3001`. New origins need to be added there.
- **Runs are stored at `<repo>/runs/{run_id}/`** by default and git-ignored via `runs/*/` (with `runs/.gitkeep` as the exception). Don't commit generated runs.
- The fixture path (`backend/app/fixtures/key_chest_puzzle.json`) is the integration-test ground truth — `test_referee.py:test_canonical_solution_path_solves_fixture` walks its `solution_path`. Keep them in sync.
