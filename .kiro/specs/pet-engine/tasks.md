# Implementation Plan: pet-engine

## Overview

Build the pet engine as a pure, UI-free TypeScript module in `src/engine/`, following the layered pipeline from the design: shared types and public constants → day calendar → decay math → test generators → validator → chronological fold → public `computePetState` API. Each implementation step is followed by fast-check property tests and example-based unit tests, using the 19 correctness properties from the design. The project is scaffolded from scratch (Vite + React + TypeScript + Vitest + fast-check), and the engine has no dependency on React, the DOM, or the wall clock.

## Tasks

- [x] 1. Scaffold project and set up the test infrastructure
  - Create `package.json` (Vite React-TS template, plus `fast-check` and `vitest` devDependencies), `tsconfig.json` (strict mode), `vitest.config.ts`, and `.gitignore`
  - Add `test` script running `vitest --run` (never watch mode)
  - Create minimal `src/` entry placeholder so the TypeScript build passes
  - _Requirements: 9.1_

- [x] 2. Define shared types, public constants, and error union
  - [x] 2.1 Create `src/engine/types.ts` with `PetEvent` (PetCreated, HabitAdded, HabitRemoved, CheckIn, Reversal, Pause, Resume), `Stats`, `PetState`, `DayStreakInfo`, `HabitId`, `CheckInId`, `EventLog`
    - Exactly match the discriminated unions and interfaces in the design data models
    - _Requirements: 1.1, 10.1_
  - [x] 2.2 Create `src/engine/errors.ts` with the `EngineError` discriminated union (`validation` with `eventIndex` + `reason`, `invalid-log`)
    - Engine never throws for bad input; all failures returned as `EngineError`
    - _Requirements: 8.4_
  - [x] 2.3 Create `src/engine/constants.ts` with public constants: `HATCH_STATS` (all 80), `CHECK_IN_HUNGER_GAIN = 25`, `CHECK_IN_HAPPINESS_GAIN = 15`, `CHECK_IN_HEALTH_GAIN = 10`, `CHECK_IN_ENERGY_GAIN = 10`, decay rates (hunger 25/12, happiness 5/3, energy 25/18, health 1, per hour), `RESURRECTION_BASELINE` (all 60), `MAX_HABITS = 3`, `MIN_HABITS = 1`
    - _Requirements: 4.2, 7.6, 11.1, 10.1_

- [x] 3. Implement day calendar
  - [x] 3.1 Create `src/engine/calendar.ts`: `dayIndex(ts, tzOffsetMinutes) = floor((ts + offsetMs) / 86_400_000)`, local-midnight enumeration between two timestamps, day-boundary helpers
    - Pure integer arithmetic only; no `Date` timezone machinery
    - _Requirements: 1.7_
  - [x] 3.2 Write unit tests for the calendar
    - Verify ±1440-minute offset shifts day index by exactly ±1; a 23:30-local check-in moves across a day boundary when the offset shifts; midnights enumerate correctly
    - _Requirements: 1.7_

- [x] 4. Implement decay math
  - [x] 4.1 Create `src/engine/decay.ts`: per-millisecond linear rates, interval integration clamped to [0, 100], zero-crossing time computation for hunger/happiness, gated health decay (only when hunger or happiness is 0)
    - Integration must be exact so t0→t2 equals t0→t1 then t1→t2 for any split point
    - _Requirements: 4.1, 4.3, 4.4, 2.2_
  - [x] 4.2 Write property tests for decay
    - **Property 8: Health decay gating** — test directly on the decay functions with arbitrary starting stats: health never decreases over an interval in which hunger > 0 and happiness > 0 throughout
    - **Validates: Requirements 4.4**

- [x] 5. Build the fast-check generators
  - [x] 5.1 Create `src/engine/__tests__/generators.ts`: `arbHabitId`, `arbCheckInId`, `arbTzOffset` ([-720, 840]), `arbTs` (bounded ~30-day window), `arbValidLog` (stateful chronological generator valid by construction), `arbValidLogGhost`, `arbMalformedLog`, `arbFutureEvents`, `arbPauseInterval`
    - `arbValidLog` tracks the same invariants the validator enforces (habit sizes, active check-ins per day, active habits per timestamp)
    - _Requirements: 9.1, 9.2_

- [ ] 6. Implement event log validator
  - [x] 6.1 Create `src/engine/validate.ts`: structural pass (known types, numeric ts, chronological order, PetCreated first) and semantic pass (habit set size 1–3 at every step, no duplicate active check-in per habit/day, check-ins only for active habits, reversal references known check-in, query-time truncation `ts <= queryTime`)
    - Redundant reversals, redundant Pause, redundant Resume are idempotent no-ops, not errors
    - Return normalized truncated log or `EngineError` with event index and reason
    - _Requirements: 8.4, 3.2, 3.6, 10.5, 10.7, 1.6_
  - [ ] 6.2 Write unit tests for the validator
    - One example per error row in the design's Error Handling table, asserting reason string and event index; redundant pause/resume/reversal accepted
    - _Requirements: 8.4, 5.5, 5.6, 3.4_
  - [x] 6.3 Write property tests for validation
    - **Property 6: Check-in validation** — duplicate active check-in per habit/day rejected; check-in for inactive habit rejected; pre-PetCreated events rejected
    - **Validates: Requirements 3.2, 3.6, 10.7**
    - **Property 19: Malformed log rejection** — out-of-order timestamps, unknown type, missing ts, pre-PetCreated event all yield descriptive `EngineError`, never a `PetState`
    - **Validates: Requirements 8.4, 9.4**
    - **Property 15: Habit set size invariant** — active set size in [1, 3] at every query; validator rejects HabitAdded beyond 3 and HabitRemoved below 1
    - **Validates: Requirements 10.2, 10.3, 10.5, 9.5**

- [ ] 7. Implement the chronological fold and state machine
  - [ ] 7.1 Create `src/engine/fold.ts`: `FoldState` accumulator (ts, un-clamped stats, habit activation intervals, active/reversed check-ins, pause, ghost, streak, resurrected) and the timeline walk merging event timestamps, local midnights, and stat-zero crossings; decay applied only while alive and unpaused; ghost at health 0 freezes stats; check-ins while ghost change no stats; day/streak evaluation at each midnight with union-semantics day habit sets, neutral paused days (a day overlapping a pause is neutral unless it is a Full_Habit_Day), streak only on days strictly after ghost-entry day; resurrection at 3 consecutive full-habit days restoring `RESURRECTION_BASELINE`; export the internal continuation function for Property 7
    - _Requirements: 4.1, 5.1–5.6, 6.1–6.5, 7.1–7.5, 3.4_
  - [ ] 7.2 Write property tests for decay over the fold, ghost, pause, and streak behavior
    - **Property 7: Decay decomposition** — fold t0→t1 then continue from the t1 state to t2 equals one fold t0→t2 (test the exported continuation function)
    - **Validates: Requirements 4.3, 9.3**
    - **Property 9: Gentle decay (72-hour guarantee)** — from a log with only PetCreated, alive and health > 0 for every query in the first 72 hours
    - **Validates: Requirements 4.5**
    - **Property 10: Pause idempotence and freezing** — redundant Pause/Resume change nothing; stats(T) equal stats(pause start) for T inside the interval
    - **Validates: Requirements 5.2, 5.4, 5.5, 5.6**
    - **Property 11: Ghost stat freeze** — stats(t1) equal stats(t2) between ghost entry and resurrection; check-ins while ghost leave all four stats unchanged
    - **Validates: Requirements 6.1, 6.2, 6.5**
    - **Property 12: Full-Habit-Day definition and streak tracking** — a day is full iff every habit in that day's Active_Habit_Set has an Active_Check_In; streak reset on missed/reversed days matches this exactly
    - **Validates: Requirements 10.6, 7.4, 9.5**
    - **Property 13: Ghost-entry-day exclusion** — resurrection streak uses only days after the ghost-entry day; with 0/1/2 qualifying days the pet stays ghost
    - **Validates: Requirements 7.1, 7.5**
    - **Property 14: Pause neutrality of streak days** — pause intervals covering whole streak days neither count nor break the streak
    - **Validates: Requirements 7.2**
  - [ ] 7.3 Write unit tests for ghost/resurrection scenarios
    - After the 3rd consecutive full day, stats equal `RESURRECTION_BASELINE` at the resurrection instant; with 1 or 2 full days, `alive === false`; stats frozen exactly at ghost-entry values
    - _Requirements: 7.3, 7.5, 7.6, 6.2_

- [ ] 8. Implement the public API and wire the pipeline
  - [ ] 8.1 Create `src/engine/index.ts`: `computePetState(log, queryTime, tzOffsetMinutes)` wiring validator → calendar → fold, clamping stats on emit, returning `PetState` or `EngineError`; export `validateEventLog` and all public constants; no side effects, no wall-clock, no mutable stat storage
    - _Requirements: 1.1, 1.6, 2.3, 2.4, 8.3_
  - [ ] 8.2 Write property tests for the public API invariants
    - **Property 1: Determinism** — repeated calls with equal inputs (including tz offset) return deep-equal states
    - **Validates: Requirements 1.1, 1.2, 1.5, 8.1**
    - **Property 2: Irrelevant payload immunity** — extra fields the engine does not consume leave the state unchanged
    - **Validates: Requirements 1.4**
    - **Property 3: Query-time filtering / append-only stability** — appending events with ts > T never changes the state at T
    - **Validates: Requirements 1.6, 8.2**
    - **Property 4: Stat clamping invariant** — every stat in [0, 100] for every generated log
    - **Validates: Requirements 2.1, 2.2, 2.3, 9.2**
    - **Property 5: Reversal round-trip** — reversed check-in equals never-appended at T ≥ reversal time; double reversal is inert; re-check-in after reversing the only active check-in is accepted
    - **Validates: Requirements 3.2, 3.4, 3.5, 9.3**
    - **Property 16: Hatch baseline** — log with exactly one PetCreated: all four stats 80, habit set from payload
    - **Validates: Requirements 10.1, 10.2**
    - **Property 17: Check-in delta formula** — post = min(100, pre + constant); delta equals the constant whenever pre + constant ≤ 100
    - **Validates: Requirements 11.1, 11.2, 11.3, 9.5**
    - **Property 18: Timezone day attribution** — day index is a pure function of (ts, offset); ±1440 offset shifts the index by exactly ±1
    - **Validates: Requirements 1.7**
  - [ ] 8.3 Write unit tests for check-in effects and hatch
    - Each stat delta equals its public constant, unclamped and clamped-at-100 cases; hatch stats exactly 80; initial habits from payload
    - _Requirements: 11.1, 11.2, 10.1, 10.2_

- [ ] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Integrate with the React app boundary
  - [ ] 10.1 Create a thin `src/App.tsx` that imports the engine module so the Vite build compiles, plus a smoke test asserting the engine module imports with no DOM usage
    - _Requirements: 8.3_

- [ ] 11. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- All property/unit test sub-tasks are required because Requirement 9 mandates the fast-check suite; none are optional
- Each task references specific requirements for traceability; properties reference their design property numbers
- Run tests with `vitest --run` only (never watch mode)
- Property tests use `fc.assert(prop, { numRuns: 100 })` minimum, 200 for streak/resurrection properties 12–14

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "4.1"] },
    { "id": 4, "tasks": ["4.2", "5.1"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3"] },
    { "id": 7, "tasks": ["7.1"] },
    { "id": 8, "tasks": ["7.2", "7.3"] },
    { "id": 9, "tasks": ["8.1"] },
    { "id": 10, "tasks": ["8.2", "8.3"] },
    { "id": 11, "tasks": ["9"] },
    { "id": 12, "tasks": ["10.1"] },
    { "id": 13, "tasks": ["11"] }
  ]
}
```

## Change Log

- 2026-12-02: Reordered — generators (now task 5) moved before validator tests; Properties 7 & 9 moved from decay tests into fold tests (they depend on the fold and generators); Property 8 tested directly on decay functions; removed redundant TypeScript-compile smoke test (old 10.2); added ghost check-in and partial-pause rules to fold task.