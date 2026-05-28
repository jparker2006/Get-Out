# Get Out: A Cooperative Multi-Agent Escape Room with a Generative Designer Pipeline

## Abstract

We describe Get Out, a prototype system in which a crew of large language model
(LLM) agents generates a cooperative escape-room puzzle, partitions information
and capabilities across three player agents so that no single agent can solve
the puzzle alone, and runs the resulting puzzle to completion under a
deterministic referee. A second observer agent writes a post-mortem after each
run. The system is built around a typed event stream that persists every model
output, world transition, and message to disk and broadcasts the same stream to
a browser client over Server-Sent Events. The implementation is small (one
backend service and one Next.js frontend), uses Anthropic's Claude models with
structured tool-use for every generative step, and produces fully replayable
traces. Across eleven recorded runs the system solves roughly half its
generated puzzles within a configurable turn cap, with the failures revealing
a small set of recurring coordination failure modes that we summarize.

## 1. Introduction

Cooperative escape rooms are a useful microcosm for studying multi-agent
coordination under information asymmetry. The task has clear win conditions,
a small action space, and an intuitive notion of partial information: each
player sees some of the world and not the rest, and progress requires
communicating across that boundary. Several axes of difficulty can be tuned
independently — the number of rooms, the depth of object dependencies, the
number of mandatory hand-offs between players — and the system can be observed
turn by turn, which makes it amenable to replay-based analysis.

Get Out is a working implementation of this idea using LLM agents. Three
distinct concerns are kept separate by construction:

- **Generating a puzzle** that is provably solvable through cooperation and not
  solvable by any single player. This is done by a pipeline of generative
  agents (Architect → Worldsmith → Partitioner) followed by a deterministic
  Adversary that validates against the simulator's own rules, and an Editor
  agent that revises when validation fails.
- **Running the puzzle** as a turn-based simulation. Three Player agents take
  turns proposing actions; a Referee adjudicates each action against the
  current `WorldState`; a MessageBus delivers public utterances and direct
  messages.
- **Explaining the run** after the fact. An Analyst agent reads the full event
  trace and produces a markdown post-mortem.

The work reported here is exploratory engineering. We do not introduce a new
training method, benchmark, or claim about LLM capability. We do offer a
self-contained testbed where information asymmetry, communication, and
plan recovery can be observed in artifacts that are stored, replayed, and
diffed.

## 2. System Design

### 2.1 Schemas as the contract

Every artifact in the system is a Pydantic model with `extra="forbid"` and
strict field validation. A `PuzzleSpec` carries between five and eight
`Object`s, two to three `Location`s, a `WinCondition`, exactly three
`AgentView` records, an optional `solution_path` of canonical `Action`s, and
metadata. The schema enforces that the three agents are exactly `p1`, `p2`,
`p3`; that no `Action.targets` entry is an agent id (recipients live in
`args.recipient`); that the seven supported verbs (`examine`, `move`, `use`,
`combine`, `unlock`, `give`, `say`) carry exactly the right target arity; and
that `say` is in every agent's `allowed_action_types`. The shared schema is
what allows the deterministic Adversary, the generative agents, and the
runtime to operate on the same data without ad-hoc validation glue.

Object mechanics are expressed as a small set of property keys interpreted by
the Referee: `locked`, `code`, `requires_key`, `contains`, `hidden`,
`requires_object`, `opens`, `portable`, `activated_by`, `use_reveals`,
`creates`, and `held_by`. There are exactly three mechanisms by which a hidden
object becomes non-hidden in play: a `combine` whose `args.creates` (or whose
input's `properties.creates`) names the hidden id, an `unlock` of a container
whose `contains` names the hidden id, or a `use` that activates a target whose
`use_reveals` names the hidden id. This closed set of mechanisms is what the
Adversary's static checks and the designer prompts both encode.

### 2.2 The designer pipeline

`DesignerPipeline.generate` runs the puzzle factory as a sequence of LLM tool
calls coordinated by Python. The Architect designs backward from the win
condition and submits a `SolutionPlan` (a `summary`, a `WinCondition`, an
ordered `solution_path` of `Action`s, and free-form `constraints`). The
Worldsmith reads this plan and emits a `WorldDraft` of concrete objects and
locations that supports every action in the plan, including red herrings.
The Partitioner reads the combined plan and world and emits three
`AgentView`s, choosing each agent's starting location to be the location of
its first non-`say` action and choosing visibility windows narrow enough that
no single agent can execute the canonical path alone but wide enough that each
can execute their own steps.

The Adversary is the only designer-side agent that is not an LLM. It
instantiates the same `Referee` used at runtime and replays the canonical
`solution_path`; if any action fails, validation fails. It then re-instantiates
the world three more times — once per player — and re-attempts the entire path
with that single player as the actor for every step, reporting any solo
solvers. Finally it runs a small set of static checks against `combine`
products (the named product object must exist in `objects`, must be
`hidden: true` at start, and must not appear as an input target of its own
combine). A puzzle passes validation only if the canonical path solves it,
no single player can solo-solve it, and the static checks find no issues.

When validation fails, the Editor agent receives both the puzzle and the
`ValidationReport` and either submits a revised `PuzzleSpec` or signals
`discard`. The pipeline runs up to three editor iterations per design attempt
and up to two full restarts before raising; every intermediate puzzle is
snapshotted as a `puzzle_snapshot` event so the trace records the design
trajectory and not only its final state.

### 2.3 Runtime

`run_turn_loop` advances time. On each turn the next player in round-robin
order is asked for one decision. A scripted code path is available
(`GET_OUT_SCRIPTED_RUNTIME=1` or `model="fixture"`) to drive deterministic
tests without LLM calls; otherwise the player is a `Player` agent, an LLM
specialized only by the per-agent context that `build_player_context_messages`
assembles.

That context is the single point at which information asymmetry is enforced.
Each player receives its `agent_id`, remaining turns, its full `persistent_view`
(the static visibility lists and `known_facts` from the puzzle), a
`visible_world` block listing every object the agent can currently see, the
public chat in order, only the direct messages it sent or received, its own
prior `action_result`s, and the actions of teammates who are currently
co-located with it. The set of visible objects unions the static
`visible_object_ids` with anything that has appeared in this agent's
`world.revealed_properties` (so an object given to the agent, or revealed by
their own `examine`, surfaces in subsequent turns). Each visible object carries
its current `location_id`, a derived `co_located` boolean, and the values of
properties the agent has either seen statically or revealed by examination.
Properties not yet revealed are masked as the literal string
`<examine to reveal>`. A small set of properties is always visible on any
object the agent can see at all — `locked`, `portable`, `hidden`, and
`held_by` — so that the irreducible state of the world is never hidden from
view.

A `Player`'s decision is a `PlayerDecision` discriminated union covering
`examine`, `send_public`, `send_dm`, `act` (for any other verb), and `wait`.
Communication consumes a turn. The `MessageBus` is a thin store of public
messages and DM-channel buffers; the runtime emits the corresponding
`agent_message_public` or `agent_message_dm` event and the next player's
context picks it up.

### 2.4 The referee

The Referee owns the only mutable `WorldState`. Each verb has a handler; each
handler raises a `RefereeError` (which becomes a failed `ActionResult` rather
than an exception) when preconditions are not met. Visibility is checked
before any verb runs: an object is visible to an actor if it is in the actor's
static `visible_object_ids`, if any property of it has been revealed to the
actor, or — added recently — if it is held by another agent who is in the
same location as the actor. `examine` requires that the actor and the object
be co-located, which prevents an agent from learning a door's
`requires_object` value from across the map and then being puzzled when `use`
later refuses to act on it. Pickup, give, combine, use, and unlock all
delegate to `_can_access_object`, which requires either possession by the
actor or presence in the actor's room with no other holder. `move` is
overloaded: a single location-id target moves the actor (carrying any
`held_by: actor` items), a single object-id target picks up the object, and
two targets place a held object into a location.

### 2.5 Event stream and persistence

`RunStore` is the single point of disk I/O. Each run gets a directory
containing `config.json`, `puzzle.json`, `trace.jsonl`, and `analyst.md`.
Every event is appended to `trace.jsonl` under a per-run lock, assigned a
monotonic sequence number, and broadcast through an in-memory
`EventBroadcaster` queue. The HTTP endpoint at
`GET /runs/{id}/events?last_seq=N` first replays any persisted events past
`N`, then transitions seamlessly to live broadcast — the same code path serves
both the live browser client and any reconnection mid-run. Sixteen event
types are defined as a `Literal` union, ranging from the designer phase
markers through `world_update` snapshots after each turn to the terminal
`analyst_report` and `run_completed`. The frontend reducer rebuilds a
visual `VisualState` by walking the event log forward from the most recent
`world_update`, and the same reducer drives both live and replay modes.

### 2.6 Analyst

After the turn loop terminates (by win, by turn cap, or by error), the
Analyst agent is invoked with the full event list and the final `WorldState`.
Its prompt asks for outcome, key turning points, communication patterns,
which agents carried progress, where the players got stuck, and calibration
suggestions for the designer. Its output is a single markdown document that
is written to `analyst.md` and emitted as an `analyst_report` event so the
client can render it.

## 3. Experimental Setup

A run is parameterized by a `RunConfig`: `num_players` is fixed at three,
`complexity` is fixed at `small`, `turn_cap` defaults to sixty, and `model`
and `theme_hint` are optional. Submitting `model: "fixture"` short-circuits
the designer pipeline by loading a hand-authored puzzle
(`backend/app/fixtures/key_chest_puzzle.json`) and is used as the canonical
ground truth for the test suite (`test_canonical_solution_path_solves_fixture`
walks its `solution_path` step by step through the Referee).

In normal operation every generative agent calls the Anthropic API with
structured tool-use. The Architect, Worldsmith, Partitioner, and Editor each
declare a single tool whose `input_schema` is the JSON Schema of their
expected output model; the runtime forces the model to call that tool
(`tool_choice={"type": "tool", "name": tool_name}`). Parsed tool input is
validated against the same Pydantic model; on a `ValidationError` the loop
retries up to three times with the error message appended to the conversation.
On HTTP 404 the agent walks a fallback chain of Claude model identifiers. The
default model is `claude-sonnet-4-6`.

The system does not currently compute reward signals or aggregate metrics
beyond what is implicit in the event trace: success or failure of each
action, total turns consumed, per-agent input and output token counts (
emitted on every `designer_message` and `agent_thought`), and the Analyst's
qualitative observations. There is no curriculum, no learned policy, and no
agent fine-tuning — every agent is a stock Claude model conditioned on its
system prompt and the run-specific context.

## 4. Results

Eleven runs are persisted under `/runs`. Six terminated with `puzzle_solved`
and five with `puzzle_failed`. All five failures terminated at exactly the
configured `turn_cap`, suggesting the dominant failure mode is exhausting time
rather than reaching an unrecoverable state — agents continue to act until
they are stopped. The successful runs solved their puzzles in 9, 12, 21, 23,
25, and 26 turns, with a median near 22. Turn caps in the recorded set vary
between 20 and 40 (28 is the most common, reflecting an older default), and a
sixty-turn default was adopted after the largest failure to give cooperative
recovery more slack.

Reading the Analyst reports alongside the traces, the failures cluster around
a small number of patterns. Players repeat an action that has failed several
times in a row, particularly when the failure mode is positional (an object
or door in another room). Players also misinform each other: an agent
correctly observing that a chip is in their teammate's hand may
incorrectly assert that the door it unlocks is in the same room, after which
the holding agent acts on the asserted belief rather than its own context.
Three recent changes to the player context — surfacing each visible object's
`location_id` and a derived `co_located` flag, expanding `visible_objects` to
include dynamically revealed objects, and synthesizing a `repeated_failure`
summary when the most recent action has failed identically two or more turns
in a row — target these specific patterns; their effect on the success rate
has not yet been measured systematically.

## 5. Related Work

Park et al.'s generative agents simulation [REF: Park et al., 2023]
established that an explicit memory/reflection architecture is sufficient
for LLM-driven characters to exhibit recognizable social behavior in a
shared environment. Get Out shares the structure of multiple LLM agents
interacting through a shared world but has a much smaller behavioral scope
(seven verbs, a single cooperative objective) and substitutes long-term
memory for a fully observable turn-by-turn event trace.

Multi-agent debate frameworks [REF: Du et al., 2023; Liang et al., 2023]
use multiple LLM instances to critique and refine one another's reasoning;
Get Out's designer crew is structurally similar — one agent proposes, others
constrain or revise — but it is applied to puzzle authoring rather than to
question answering, and the Adversary in the loop is a deterministic
program rather than another LLM.

Work on emergent communication in cooperative settings [REF: Foerster et al.,
2016; Lazaridou et al., 2017; Lewis et al., 2017] studies whether learned
agents develop protocols for transmitting information under partial
observability. Our agents do not learn; they communicate in natural language
under prompt-encoded discipline. The interest of the present setup is not
whether communication emerges but whether it remains accurate under
information asymmetry.

## 6. Limitations

The validation guarantee from the Adversary is structural, not behavioral.
It checks that a single canonical path exists and that no single player can
execute that exact path alone, but it does not enumerate alternative paths
and does not simulate noisy or imperfect agent play. Puzzles that pass
validation can still fail in execution because of pragmatic factors the
Adversary does not model: agents that loop on failed actions, that
miscommunicate the location of objects, or that exhaust turns coordinating
trivially.

The runtime is fully observable through the event trace, but the agents
themselves are not. Each Player is a stateless LLM call whose only persistent
state is what the next context window reconstructs from events. There is no
intra-agent memory, no reasoning trace persisted across turns, and no shared
plan structure between teammates beyond the public chat.

The frontend visualization filters speech bubbles correctly (DMs are only
shown to god mode, sender, and recipient) but does not yet filter objects or
agents per viewer, so the agent-perspective panels currently overshow.

The puzzle space is small by construction: between two and three locations,
between five and eight objects, exactly three players. Designs that need more
than three rooms are rejected by the schema and forced into the Editor's
revision loop, which has produced confusing topologies (the canonical example
in `/runs/20260528-143628-a973c1b6` moves an exit door into a hallway after
the Editor collapses a four-room plan).

Finally, the success/failure numbers in §4 are not an experiment. They are
the residue of development runs against several models, varying turn caps,
and an evolving prompt set, and should be read as feasibility evidence rather
than measurement.

## 7. Future Work

The most direct extensions sit inside the existing pipeline. The Adversary
could be promoted from a single canonical-path check to a small ensemble of
imperfect simulated players; if any of them solo-solves, the puzzle is
rejected just as it is today, but a much broader class of pragmatic
shortcuts becomes visible. The Editor could be required to reconcile
`known_facts` with structural changes it makes — a recurring failure mode
in current runs is the Editor relocating an object without rewriting the
prose hint that pointed to its old location. The agent-perspective views in
the frontend could implement the per-object visibility filter that the
reducer's data already supports, closing the gap between the simulator's
notion of partial observability and the rendered visualization.

Beyond the immediate prototype, the same testbed could be used to
investigate whether prompted agents can learn to detect their own dead-end
loops more reliably than a hand-written `repeated_failure` heuristic; whether
larger puzzle graphs require explicit agent-side planning rather than
turn-by-turn reaction; and whether the Analyst's post-mortems can be folded
back into the designer prompts as in-context examples of failure patterns
to avoid.
