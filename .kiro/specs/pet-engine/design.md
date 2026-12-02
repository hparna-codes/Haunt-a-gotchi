# Design Document: pet-engine

## Overview

The pet engine is a pure, UI-free TypeScript module that computes the full state of a Haunt-a-Gotchi pet from an append-only event log. Every call to the engine is a `Computation`: a pure function of `(Event_Log, queryTimestamp, timezoneOffsetMinutes)` that returns a `Pet_State` snapshot. The module performs no I/O, reads no wall-clock, and mutates nothing. This makes the engine trivially unit-testable, fully reproducible for debugging, and a good fit for fast-check property-based testing.

The engine lives in `src/engine/` of the React + TypeScript app and has no dependency on React, the DOM, or any runtime clock. The UI layer appends events (produced by user actions) to the log and calls the engine to render state.

### Design Goals

1. **Determinism**: same inputs, same output, always (Requirement 1.2, 8.1).
2. **Purity**: no side effects, no wall-clock, no mutable stat storage (Requirement 8.3).
3. **Decomposability**: decay integrates piecewise-linearly so evaluating t0→t2 equals t0→t1 then t1→t2 (Requirement 4.3).
4. **Gentle decay**: a freshly hatched, uncared-for pet cannot die before 72 hours (Requirement 4.5).
5. **Total correctness under clamping**: stats always in [0, 100] (Requirement 2).

### Key Design Decisions and Rationale

- **Fold over an exact timeline, not "since last event" ticking.** Decay is defined as continuous per-millisecond linear rates, evaluated exactly by splitting time into segments bounded by events, day boundaries, and stat-zero crossings. This is what makes the decomposition property (4.3) hold by construction: an autonomous, deterministic integration composes exactly at any split point.
- **Reversal is a logical delete, not a compensating stat delta.** A reversed check-in is treated as absent in all computations (Requirement 3.4), which gives the reversal round-trip property (3.5) for free and allows a fresh check-in the same day (3.2).
- **Calendar days are derived from the explicit timezone offset.** Day index = `floor((utcMs + offsetMs) / 86_400_000)`. No `Date` timezone machinery is used, so day attribution is a pure integer function of the offset (Requirement 1.7).
- **Day-based logic (streaks) is evaluated by a chronological fold that walks event times and local midnights.** The internal accumulator carries everything needed (streak counter, habit intervals, reversed check-in set, pause state, ghost state), so the fold is genuinely incremental and the decomposition property extends to ghost/resurrection logic.
- **Validation is a separate pass before computation.** Malformed or semantically invalid logs produce a descriptive error, never a state (Requirement 8.4, 3.2, 10.5, 10.7).

## Architecture

The engine is a layered pure pipeline:

```mermaid
flowchart LR
    subgraph Inputs
        LOG[Event_Log]
        QT[queryTimestamp]
        TZ[timezoneOffsetMinutes]
    end
    VAL[validateEventLog] --> FOLD
    subgraph computePetState
        VAL[Validator]
        FOLD[Chronological Fold<br/>decay + events + day boundaries]
        DAY[Day Calendar<br/>day index, day boundaries]
    end
    VAL -->|EventLog| FOLD
    DAY -->|midnight timestamps| FOLD
    FOLD --> OUT[Pet_State snapshot]
```

Processing stages:

1. **Validation** (`validateEventLog`): structural and semantic checks (chronological order, known types, PetCreated first, habit-set size 1–3, no duplicate active check-in per habit/day, check-ins only for active habits). Returns either a list of `ValidationError`s or the normalized log truncated to `ts <= queryTimestamp` (Requirement 1.6).
2. **Day calendar**: given the offset, computes the local-day index of the hatch time and enumerates local midnight timestamps (in UTC ms) between hatch and query time, so the fold can advance day-by-day.
3. **Chronological fold**: walks a merged, strictly increasing sequence of *time points* — every event timestamp, every local midnight, and every computed stat-zero crossing — carrying the accumulator described below. At each point it applies decay over the elapsed interval, then the event or day effect. Terminates at the query timestamp, clamps, and emits the snapshot.

### Fold accumulator (internal)

```typescript
interface FoldState {
  ts: number;                    // current fold position (UTC ms)
  stats: Stats;                  // un-clamped carried values (clamped on emit; invariants keep them in range)
  habits: HabitInterval[];        // per-habit activation intervals (from PetCreated/HabitAdded/HabitRemoved)
  activeCheckIns: CheckInId[];    // check-ins not reversed, ts <= now
  reversed: Set<CheckInId>;
  pause: { paused: boolean; since: number | null };
  ghost: { ghost: boolean; entryDay: DayIndex | null };
  streakDays: number;             // consecutive qualifying full-habit days since ghost entry
  resurrected: boolean;
}
```

Decay is applied between consecutive time points only while `!ghost.ghost && !pause.paused`, using the rates below. When hunger or happiness reaches 0 mid-interval, the fold splits the interval at the crossing and health decay begins (or continues) in the sub-interval, which keeps the integration exact and compositional.

## Components and Interfaces

### Public API (module `src/engine/`)

```typescript
// index.ts — the entire public surface
export function computePetState(
  log: PetEvent[],
  queryTime: number,        // UTC ms epoch
  tzOffsetMinutes: number, // e.g. 330 for UTC+05:30; sign matches Date#getTimezoneOffset negated
): PetState | EngineError;

export function validateEventLog(
  log: PetEvent[],
  queryTime: number,
  tzOffsetMinutes: number,
): PetEvent[] | EngineError; // returns events with ts <= queryTime, or error

// Public constants (Requirements 4.2, 7.6, 11.1)
export const HATCH_STATS: Readonly<Stats>;                    // { hunger: 80, happiness: 80, health: 80, energy: 80 }
export const CHECK_IN_HUNGER_GAIN = 25;
export const CHECK_IN_HAPPINESS_GAIN = 15;
export const CHECK_IN_HEALTH_GAIN = 10;
export const CHECK_IN_ENERGY_GAIN = 10;
export const DECAY: Readonly<Record<'hunger' | 'happiness' | 'energy', number>>; // per hour, alive & unpaused
export const HEALTH_DECAY_PER_HOUR: number; // applies only while hunger === 0 or happiness === 0
export const RESURRECTION_BASELINE: Readonly<Stats>;
export const MAX_HABITS = 3;
export const MIN_HABITS = 1;
```

`computePetState` never throws for well-formed input; all failures are returned as the `EngineError` discriminated union.

### Internal components

| Component | File | Responsibility |
|---|---|---|
| Validator | `src/engine/validate.ts` | Structural + semantic validation; query-time truncation |
| Day calendar | `src/engine/calendar.ts` | `dayIndex(ts, tz)`, local-midnight enumeration, day boundaries |
| Fold | `src/engine/fold.ts` | Timeline walk, decay integration, event application, day/streak transitions |
| Decay | `src/engine/decay.ts` | Pure functions: rates, zero-crossing times, interval integration |
| Types & errors | `src/engine/types.ts`, `src/engine/errors.ts` | Shared types, `EngineError` union |
| Generators | `src/engine/__tests__/generators.ts` | fast-check arbitrary `PetEvent[]` (see Testing Strategy) |

## Data Models

```typescript
// ---------- Events (append-only log) ----------
export type PetEvent =
  | { type: 'PetCreated'; ts: number; habitIds: HabitId[] }            // 1–3 habits
  | { type: 'HabitAdded'; ts: number; habitId: HabitId }
  | { type: 'HabitRemoved'; ts: number; habitId: HabitId }
  | { type: 'CheckIn'; ts: number; habitId: HabitId; id: CheckInId }    // UTC timestamp
  | { type: 'Reversal'; ts: number; reversesCheckInId: CheckInId }
  | { type: 'Pause'; ts: number }
  | { type: 'Resume'; ts: number };

export type HabitId = string;
export type CheckInId = string;

export interface EventLog {
  events: PetEvent[]; // append-only, strictly non-decreasing ts
}

// ---------- Output ----------
export interface Stats {
  hunger: number;    // [0, 100]
  happiness: number; // [0, 100]
  health: number;    // [0, 100]
  energy: number;    // [0, 100]
}

export interface DayStreakInfo {
  currentStreak: number;      // consecutive full-habit days (post-ghost-entry, non-neutral)
  daysToResurrection: number; // 3 - currentStreak while ghost, else 0
}

export interface PetState {
  asOf: number;               // query timestamp (UTC ms)
  stats: Stats;
  alive: boolean;             // false while ghost
  ghostEntryDay: number | null; // local day index, null if never ghost
  paused: boolean;
  activeHabitIds: HabitId[];  // active at query time, size 1–3
  streak: DayStreakInfo;
}

// ---------- Errors ----------
export type EngineError =
  | { kind: 'validation'; eventIndex: number; reason: string } // Requirement 8.4
  | { kind: 'invalid-log'; reason: string };
```

### Decay constants (72-hour guarantee verified)

Per-hour decay while alive, unpaused, for hunger, happiness, energy. Health decays only while hunger or happiness is 0:

| Stat | Rate | 100 → 0 takes |
|---|---|---|
| hunger | 25/12 ≈ 2.0833 /h | 48 h |
| happiness | 5/3 ≈ 1.6667 /h | 60 h |
| energy | 25/18 ≈ 1.3889 /h | 72 h |
| health (gated) | 1 /h | 100 h |

Worst case from full stats with no care: hunger reaches 0 at t = 48 h (before happiness at 60 h), so health starts decaying at 48 h. At t = 72 h, health = 100 − 24 = 76 > 0. **No ghost before 72 hours; earliest possible ghost is about 118 h (pet hatches at 80).** Requirement 4.5 holds with a wide margin.

Check-in effects (applied at the check-in's timestamp, before subsequent decay):

| Stat | Gain |
|---|---|
| hunger | +25 |
| happiness | +15 |
| health | +10 |
| energy | +10 |

All gains clamp at 100; decay clamps at 0.

### Day, streak, and resurrection semantics

- `dayIndex(ts, tz) = floor((ts + tzOffsetMinutes * 60_000) / 86_400_000)`.
- **Day's Active_Habit_Set**: a habit belongs to day D's set iff its activation interval intersects any instant of day D (union semantics). Rationale: a habit added mid-day must still be checkable that day (Requirement 3.6 checks membership at the check-in timestamp), and a habit removed mid-day that was checked in the morning still had its chance to count. Union is the only rule consistent with per-timestamp validity.
- **Full_Habit_Day**: every habit in the day's Active_Habit_Set has an Active_Check_In (not reversed, ts within day D) on day D. A day with an empty set cannot occur (set size is always ≥ 1).
- **Neutral day**: a calendar day entirely contained in a pause interval. Neutral days are skipped by the streak: they neither increment nor reset it (Requirement 7.2). A day that overlaps any pause interval is neutral unless it is a Full_Habit_Day (then it counts).
- **Resurrection streak**: counted only over days with `dayIndex > ghostEntryDay` (the ghost-entry day itself never counts, Requirement 7.1). A non-neutral, non-full day after the ghost-entry day resets the counter to the remaining unbroken streak (0, since the break is at the end — the counter restarts from 0; Requirement 7.4). The streak is evaluated at each local midnight: after the 3rd consecutive qualifying day completes (i.e., at the midnight starting day ghostEntry + 4 at the earliest), the pet resurrects with `RESURRECTION_BASELINE = { hunger: 60, happiness: 60, health: 60, energy: 60 }`, decay resumes, and the ghost flag clears (Requirements 7.3, 7.5, 7.6).

### Ghost semantics

- Health reaches 0 (after clamping) at instant t → ghost, `ghostEntryDay = dayIndex(t)`. All decay halts; stats freeze (Requirement 6.2).
- Check-In and Reversal events continue to be validated, recorded, and evaluated while ghost (Requirement 6.3); they feed the streak but do not change frozen stats (there is nothing to gain while frozen; the check-in deltas are applied only while alive — frozen stats stay frozen until resurrection).
- The only exit from ghost is Resurrection (Requirement 6.4).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The following properties consolidate the prework analysis: redundant criteria (determinism family, reversal family, future-event/append-stability) were merged so each property provides unique validation value. All properties run against the public API with generated event logs (generators in Testing Strategy).

### Property 1: Determinism

*For any* valid event log, query timestamp, and timezone offset, calling `computePetState` repeatedly (and recomputing) always returns deep-equal `Pet_State` results.

**Validates: Requirements 1.1, 1.2, 1.5, 8.1**

### Property 2: Irrelevant payload immunity

*For any* valid event log and any set of extra fields added to events that the engine does not consume, the computed `Pet_State` is unchanged.

**Validates: Requirements 1.4**

### Property 3: Query-time filtering / append-only stability

*For any* valid event log, query timestamp T, and any set of events appended whose timestamps are all > T, `computePetState(log, T, tz)` equals `computePetState(log ++ appended, T, tz)`.

**Validates: Requirements 1.6, 8.2**

### Property 4: Stat clamping invariant

*For any* valid event log, query timestamp, and timezone offset, every stat in the returned `Pet_State` lies in [0, 100], and the internal fold never carries values outside [0, 100].

**Validates: Requirements 2.1, 2.2, 2.3, 9.2**

### Property 5: Reversal round-trip

*For any* valid event log, habit h, and day D: if a check-in c for h on D is appended and then reversed at time r, then for every query T ≥ r, `computePetState(log + c + reversal(c), T, tz)` equals `computePetState(log, T, tz)` (log without c). Additionally, reversing c a second time changes nothing, and after reversing the only active check-in of h on D, a new check-in for h on D is accepted by the validator.

**Validates: Requirements 3.2, 3.4, 3.5, 9.3**

### Property 6: Check-in validation

*For any* event log: a second Check_In for the same habit and day while a prior one is active is rejected; a Check_In for a habit not in the active set at its timestamp is rejected; a Check_In, HabitAdded, or HabitRemoved before PetCreated is rejected.

**Validates: Requirements 3.2, 3.6, 10.7**

### Property 7: Decay decomposition

*For any* valid event log, timezone offset, times t0 ≤ t1 ≤ t2: folding from t0 to t1 and then continuing the fold from the t1 state to t2 yields the same `Pet_State` as folding t0 to t2 in one step.

**Validates: Requirements 4.3, 9.3**

### Property 8: Health decay gating

*For any* valid computation, health never decreases over any interval in which the pet is alive, unpaused, and both hunger > 0 and happiness > 0 throughout.

**Validates: Requirements 4.4**

### Property 9: Gentle decay (72-hour guarantee)

*For any* event log containing only a PetCreated event, and any query T in [hatchTs, hatchTs + 72h], the pet is alive and health > 0.

**Validates: Requirements 4.5**

### Property 10: Pause idempotence and freezing

*For any* valid event log: (a) appending a redundant Pause while already paused, or a Resume while not paused, does not change any computed state; (b) for any pause interval [p, r] and any T with p ≤ T ≤ r, stats(T) equal stats(p).

**Validates: Requirements 5.2, 5.4, 5.5, 5.6**

### Property 11: Ghost stat freeze

*For any* valid log where the pet enters Ghost_State at time g, and any t1, t2 with g ≤ t1 ≤ t2 and no resurrection in (t1, t2]: stats(t1) equal stats(t2).

**Validates: Requirements 6.1, 6.2**

### Property 12: Full-Habit-Day definition and streak tracking

*For any* valid log and calendar day D: D is a Full_Habit_Day if and only if every habit in D's Active_Habit_Set has an Active_Check_In on D; the engine's streak counter and reset behavior (on a missed or reversed day) match this definition exactly.

**Validates: Requirements 10.6, 7.4, 9.5**

### Property 13: Ghost-entry-day exclusion

*For any* valid log in which resurrection occurs, the resurrection happens strictly later than the end of ghostEntryDay + 3 (the 3-day streak contains only days after the ghost-entry day); with 0, 1, or 2 consecutive qualifying days, the pet remains a ghost.

**Validates: Requirements 7.1, 7.5**

### Property 14: Pause neutrality of streak days

*For any* valid ghost log, inserting a Pause/Resume interval that fully covers whole streak days does not reset the streak counter: the same number of qualifying non-neutral days before and after still produces resurrection (shifted by the neutral days), and no reset occurs.

**Validates: Requirements 7.2**

### Property 15: Habit set size invariant

*For any* valid event log and query time, the active habit set has between 1 and 3 habits; the validator rejects any HabitAdded that would exceed 3 or HabitRemoved that would go below 1.

**Validates: Requirements 10.2, 10.3, 10.5, 9.5**

### Property 16: Hatch baseline

*For any* event log consisting of exactly one PetCreated event, computed at T = the event's timestamp: all four stats equal 80, and the active habit set equals the payload habits (size 1–3).

**Validates: Requirements 10.1, 10.2**

### Property 17: Check-in delta formula

*For any* stat vector pre ∈ [0, 100]^4 and a computation that crosses exactly one new Active_Check_In with no other stat change: post-stat = min(100, pre-stat + constant) for each stat, and the delta equals the public constant whenever pre + constant ≤ 100.

**Validates: Requirements 11.1, 11.2, 11.3, 9.5**

### Property 18: Timezone day attribution

*For any* timestamp ts and timezone offsets o1, o2: dayIndex is a pure integer function of (ts, o); shifting the offset by exactly +1440 minutes increases the day index by exactly 1 (and −1440 decreases it by exactly 1); and any check-in's attributed day differs by at most 1 between offsets (day attribution changes deterministically, never arbitrarily).

**Validates: Requirements 1.7**

### Property 19: Malformed log rejection

*For any* event log corrupted by out-of-order timestamps, an unknown event type, a missing timestamp, or a pre-PetCreated event: `computePetState` returns a descriptive `EngineError` identifying the offending event (by index or reason) and never a `Pet_State`.

**Validates: Requirements 8.4, 9.4**

## Error Handling

All failures surface through the `EngineError` discriminated union; the engine never throws for bad input and never partially mutates (it is pure, so there is nothing to mutate).

| Failure | Detection point | Error |
|---|---|---|
| Unknown event type | Validator, structural pass | `{ kind: 'validation', eventIndex, reason: 'unknown event type' }` |
| Missing/invalid timestamp | Validator | `{ kind: 'validation', eventIndex, reason: 'missing or non-numeric ts' }` |
| Non-chronological order | Validator, adjacent pair check | `{ kind: 'validation', eventIndex, reason: 'event out of chronological order' }` |
| PetCreated not first / missing | Validator | `{ kind: 'invalid-log', reason: 'log must begin with PetCreated' }` |
| HabitAdded beyond 3 habits | Validator, size simulation | `{ kind: 'validation', eventIndex, reason: 'habit set exceeds MAX_HABITS' }` |
| HabitRemoved below 1 habit | Validator, size simulation | `{ kind: 'validation', eventIndex, reason: 'habit set below MIN_HABITS' }` |
| Duplicate active check-in (habit + day) | Validator, per-day active set | `{ kind: 'validation', eventIndex, reason: 'duplicate active check-in for habit on day' }` |
| Check-in for inactive habit | Validator, interval lookup | `{ kind: 'validation', eventIndex, reason: 'habit not active at check-in time' }` |
| Reversal of unknown check-in | Validator | `{ kind: 'validation', eventIndex, reason: 'reversal references unknown check-in' }` |
| Reversal of already-reversed check-in | Validator | ignored as redundant (idempotence), not an error |
| Pause while paused / Resume while unpaused | Fold | ignored (idempotent), no error |

Day-dependent validation (duplicate check-ins per day) requires the timezone offset, so `validateEventLog` takes the same `(log, queryTime, tzOffset)` triple as the computation and the two passes share the day calendar. Redundant reversals are treated as idempotent no-ops rather than errors, mirroring the pause/resume idempotence rule and keeping the "same state as if the event never happened" guarantee (Property 5) intact.

## Testing Strategy

**Library**: [fast-check](https://github.com/dubzzz/fast-check) (npm `fast-check`), Vitest as the runner (`vitest --run`, never watch mode in CI).

**PBT applicability**: the engine is a pure function over a large input space (event logs) with universal invariants, so property-based testing is the primary strategy; example-based tests cover constants, error messages, and specific scenarios.

### Generators (the critical asset)

All properties share composable arbitraries in `src/engine/__tests__/generators.ts`:

- `arbHabitId`, `arbCheckInId`: non-empty strings.
- `arbTzOffset`: integers in [-720, 840].
- `arbTs`: integers within a bounded window (e.g., 2026-01-01 base + up to 30 days), giving decay/ghost/resurrection scenarios time to develop while keeping runs fast.
- `arbValidLog`: the core generator. Builds a log chronologically: PetCreated (1–3 habits), then a sequence of well-formed follow-up events, each generated *against the current validator state* (habit sizes, active check-ins per day, active habits at time of issue) so the output is valid by construction. This is a stateful generator (fast-check's `commands` or a custom chain) that tracks the same invariants the validator enforces.
- `arbValidLogGhost`: `arbValidLog` constrained to no care events until well past the 148-hour ghost threshold, then check-in patterns to drive streaks.
- `arbMalformedLog`: applies one corruption (swap two events, delete `ts`, inject unknown type, prepend an event before PetCreated) to a valid log.
- `arbFutureEvents`: events with ts > a given T, for Property 3.
- `arbPauseInterval`: Pause/Resume pairs, optionally spanning whole days, for Properties 10 and 14.

### Property tests (one per design property)

- Each of Properties 1–19 becomes exactly one Vitest + fast-check test, tagged:
  `// Feature: pet-engine, Property {n}: {property text}`
- **Minimum 100 iterations per property** (`fc.assert(prop, { numRuns: 100 })`; 200 for the streak/resurrection properties 12–14, where scenarios are rarer).
- Property 7 (decomposition) tests the internal `advance`/fold continuation function directly (exported from `fold.ts` for tests via an internal-only module), since the public API recomputes from scratch.
- Property 17 runs on a synthetic pre-stats vector plus a constructed log, since it must isolate a single check-in crossing.

### Unit (example-based) tests

- Hatch: stats exactly 80 at hatch ts; initial habits from payload.
- Check-in: each stat delta equals its constant, unclamped and clamped at 100 cases.
- Resurrection: after the 3rd full day, stats equal `RESURRECTION_BASELINE` at resurrection instant; with 1 or 2 full days, `alive === false`.
- Validator: one example per error row in Error Handling, asserting the reason string and event index.
- Redundant pause/resume and redundant reversal: state unchanged.
- Timezone: a check-in at 23:30 local vs an offset shift moves it across the day boundary (day attribution changes by exactly 1).

### Integration boundary

The engine has no external dependencies, so no integration tests are needed beyond a thin smoke test that the module imports into the React app's build (TypeScript compiles, no DOM usage).

### Traceability

| Requirement | Properties / tests |
|---|---|
| 1 (event-sourced) | P1, P2, P3, P18 |
| 2 (clamping) | P4 |
| 3 (check-ins/reversal) | P5, P6 |
| 4 (decay) | P7, P8, P9 |
| 5 (pause) | P10 |
| 6 (ghost) | P11 |
| 7 (resurrection) | P13, P14, unit resurrection tests |
| 8 (recompute/idempotency) | P1, P3, P19 |
| 9 (PBT testability) | the suite itself; P1–P19 |
| 10 (creation/habits) | P15, P16, P6 |
| 11 (check-in effects) | P17, unit delta tests |

## Change Log

| Date | Description |
|------|-------------|
| 2026-12-02 | Initial design: pure fold architecture, exact-integration decay (72h guarantee), day/streak semantics with tz offset, ghost/resurrection state machine, 19 fast-check properties with generator plan |
| 2026-12-02 | Fixed Property 18 (±1440 min shifts day index by ±1); partial-pause neutral days; corrected earliest-ghost to ~118 h |