# Requirements Document

## Introduction

Haunt-a-Gotchi needs a deterministic pet engine: a pure, UI-free TypeScript module that computes pet state (stats, life status) from an append-only, timestamped event log. The engine never mutates state; given the same event log, query time, and timezone offset, it always produces the same result. This makes the engine suitable for property-based testing with fast-check and safe for use in a React + TypeScript app.

## Glossary

- **Pet_Engine**: The pure functional module that computes pet state from an Event_Log.
- **Event_Log**: An append-only, chronologically ordered list of Pet_Events. The complete history is retained.
- **Pet_Event**: An immutable record with a type, a UTC timestamp, and event-specific payload (e.g., habit id).
- **PetCreated**: A Pet_Event marking the hatching of the pet; the first event of every valid Event_Log, establishing initial Stats and initial habits.
- **HabitAdded**: A Pet_Event that adds a habit to the pet's active habit set.
- **HabitRemoved**: A Pet_Event that removes a habit from the pet's active habit set.
- **Active_Habit_Set**: The set of habits (size 1–3) active on a given calendar day, determined by HabitAdded/HabitRemoved events before that day.
- **Stat**: A numeric pet attribute in the inclusive range [0, 100]. Stats are: hunger, happiness, health, energy.
- **Hunger**: Stat representing how fed the pet is (100 = fully fed).
- **Happiness**: Stat representing the pet's mood (100 = happiest).
- **Health**: Stat representing the pet's physical condition; 0 triggers Ghost_State.
- **Energy**: Stat representing the pet's rest level.
- **Habit**: A user-defined recurring activity with a unique identifier.
- **Check_In**: A Pet_Event recording that the user completed a habit on a given day.
- **Active_Check_In**: A Check_In that has not been reversed.
- **Reversal**: A Pet_Event that undoes a specific prior Check_In.
- **Decay**: The deterministic time-based reduction of Stats between events.
- **Pause_Mode**: A state, entered by a pause event and exited by a resume event, during which Decay and progression halt.
- **Ghost_State**: The state entered when Health reaches 0; the pet is a ghost.
- **Ghost_Entry_Day**: The calendar day on which the pet entered Ghost_State.
- **Resurrection**: The transition from Ghost_State back to alive, triggered by 3 consecutive Full_Habit_Days after the Ghost_Entry_Day.
- **Full_Habit_Day**: A calendar day on which every habit in that day's Active_Habit_Set has an Active_Check_In.
- **Computation**: The evaluation of the Event_Log, a query timestamp, and a timezone offset into a full Pet_State snapshot.
- **Timezone_Offset**: An explicit input to every Computation, in minutes offset from UTC, used to derive calendar day boundaries for check-in grouping, Full_Habit_Days, and streaks.
- **Pet_State**: The deterministic result of a Computation: all Stats, alive/ghost status, Pause_Mode status, and derived data.

## Requirements

### Requirement 1: Event-Sourced Computation

**User Story:** As a developer, I want pet state derived entirely from an event log, so that state is reproducible and debuggable.

#### Acceptance Criteria

1. THE Pet_Engine SHALL compute Pet_State as a pure function of the Event_Log, a query timestamp, and a Timezone_Offset.
2. WHEN the Pet_Engine performs a Computation with the same Event_Log, query timestamp, and Timezone_Offset, THE Pet_Engine SHALL return an equal Pet_State on every call (determinism; fast-check property: same inputs imply same output).
3. THE Pet_Engine SHALL retain and accept the complete Event_Log, including events older than any retention window.
4. THE Pet_Engine SHALL produce identical Pet_State for event logs that differ only in irrelevant event payload fields the engine does not consume.
5. WHEN two event logs contain the same events in the same order, THE Pet_Engine SHALL produce the same Pet_State (order of evaluation follows log order).
6. WHEN performing a Computation with query timestamp T, THE Pet_Engine SHALL consider only Pet_Events whose timestamp is <= T (future events are ignored; fast-check property: appending events with timestamp > T never changes the Pet_State at query time T).
7. WHEN the same Event_Log and query timestamp are computed with different Timezone_Offsets, THE Pet_Engine SHALL derive day boundaries from the Timezone_Offset, such that different offsets can yield different check-in day grouping, Full_Habit_Days, and streaks (fast-check property: day attribution changes deterministically with the offset; the same offset and inputs always yield the same output).

### Requirement 2: Stats and Clamping

**User Story:** As a player, I want stats that always stay within 0–100, so that the pet state remains well-defined.

#### Acceptance Criteria

1. THE Pet_Engine SHALL represent each Stat (hunger, happiness, health, energy) as a number in the inclusive range [0, 100].
2. WHEN a Stat would exceed 100 or fall below 0 as a result of Decay or any event effect, THE Pet_Engine SHALL clamp the Stat to 100 or 0 respectively.
3. WHEN a Computation completes, THE Pet_Engine SHALL return all four Stats clamped to [0, 100] (property: clamping holds for every derivable event log).
4. THE Pet_Engine SHALL compute Stats deterministically from the events; THE Pet_Engine SHALL expose no mutable Stat storage.

### Requirement 3: Habit Check-Ins and Reversal

**User Story:** As a player, I want to check in habits and undo mistakes, so that my record reflects reality.

#### Acceptance Criteria

1. WHEN the user checks in a habit, THE Pet_Engine SHALL record a Check_In Pet_Event containing the habit id and a UTC timestamp.
2. THE Pet_Engine SHALL accept at most one Active_Check_In per habit per calendar day; WHEN a second Check_In for the same habit and day is appended while a prior Check_In for that day is still active, THEN THE Pet_Engine SHALL reject the second Check_In as an invalid event; WHEN the prior Check_In has been reversed, THE Pet_Engine SHALL accept a new Check_In for the same habit on the same day (fast-check property: after reversing the only active Check_In for a habit on a day, a new Check_In for that habit on that day is valid).
3. WHEN the user reverses a Check_In, THE Pet_Engine SHALL record a Reversal Pet_Event that references the original Check_In.
4. WHEN a Reversal exists for a Check_In, THE Pet_Engine SHALL treat that Check_In as absent in all Computations (idempotency: reversing twice SHALL have no additional effect beyond the first reversal).
5. WHEN a Computation runs over a log where a Check_In is reversed, THE Pet_Engine SHALL produce the same result, at query timestamps after the Reversal, as a log where that Check_In was never appended (reversal round-trip property; fast-check property: for all query timestamps T >= reversal timestamp, state(reverse(check_in(log), T)) equals state(log-without-check-in, T)).
6. IF a Check_In is recorded for a habit that is not in the Active_Habit_Set on that day, THEN THE Pet_Engine SHALL reject the event as invalid.

### Requirement 4: Time Decay

**User Story:** As a player, I want stats to decay gently over time, so that the pet needs regular care.

#### Acceptance Criteria

1. WHILE the pet is alive and not in Pause_Mode, THE Pet_Engine SHALL apply deterministic Decay to hunger, happiness, and energy as a function of elapsed time since the last relevant event.
2. THE Pet_Engine SHALL define Decay rates as fixed, explicit constants (documented in the public API), with no randomness.
3. WHEN Decay is evaluated from t0 to t2 in a single Computation, THE Pet_Engine SHALL produce results equal to composing the results of evaluating t0 to t1 and then t1 to t2, for any t1 with t0 <= t1 <= t2 (decomposition property; fast-check property: state(log, t2) equals applying the t1 result as the starting state and evaluating t1 to t2, for arbitrary t1 between t0 and t2).
4. WHEN both hunger and happiness are greater than 0, THE Pet_Engine SHALL apply no Decay to health; WHEN hunger is 0 or happiness is 0 (while the pet is alive and not in Pause_Mode), THE Pet_Engine SHALL reduce health deterministically per the defined decay rules.
5. WHEN the pet starts at full Stats at hatch with no care events, THE Pet_Engine SHALL NOT enter Ghost_State sooner than 72 hours after hatch (gentle decay; fast-check property: from full Stats and no events after PetCreated, Health > 0 for every query timestamp in the first 72 hours after hatch).

### Requirement 5: Pause Mode

**User Story:** As a player, I want to pause the game, so that my pet does not decay while I am away.

#### Acceptance Criteria

1. WHEN a pause event is recorded, THE Pet_Engine SHALL enter Pause_Mode effective at that event's timestamp.
2. WHILE in Pause_Mode, THE Pet_Engine SHALL halt Decay and all time-based progression.
3. WHEN a resume event is recorded after a pause event, THE Pet_Engine SHALL exit Pause_Mode and resume Decay from the resume timestamp.
4. WHEN a Computation queries a timestamp inside a paused interval, THE Pet_Engine SHALL return Stats unchanged from the pause start.
5. IF a pause event occurs while already in Pause_Mode, THEN THE Pet_Engine SHALL ignore the redundant pause (idempotent).
6. IF a resume event occurs while not in Pause_Mode, THEN THE Pet_Engine SHALL ignore the resume event (idempotent).

### Requirement 6: Ghost State

**User Story:** As a player, I want my pet to become a ghost at 0 health, so that neglect has a consequence I can recover from.

#### Acceptance Criteria

1. WHEN Health reaches 0, THE Pet_Engine SHALL enter Ghost_State at that moment.
2. WHILE in Ghost_State, THE Pet_Engine SHALL halt Decay of all Stats (stats freeze at their ghost-entry values).
3. WHILE in Ghost_State, THE Pet_Engine SHALL still record and evaluate Check_In and Reversal events, because they count toward Resurrection.
4. WHEN Health rises above 0 (which cannot happen while decay is frozen except via Resurrection), THE Pet_Engine SHALL return to the alive state per the Resurrection rules.
5. WHILE in Ghost_State, Active_Check_Ins SHALL NOT change any Stat; they only count toward the Resurrection streak (fast-check property: in Ghost_State, appending a Check_In leaves all four Stats unchanged).

### Requirement 7: Resurrection

**User Story:** As a player, I want to resurrect my ghost by caring for it, so that I can recover from neglect.

#### Acceptance Criteria

1. WHILE in Ghost_State, WHEN 3 consecutive Full_Habit_Days occur, THE Pet_Engine SHALL perform Resurrection; the streak SHALL count only calendar days strictly after the Ghost_Entry_Day (the Ghost_Entry_Day itself does not count toward the streak; fast-check property: no Resurrection occurs whose 3-day streak includes the Ghost_Entry_Day).
2. WHILE in Pause_Mode, days covered by a paused interval SHALL neither count toward nor break the Resurrection streak (fast-check property: inserting a pause/resume interval spanning whole streak days leaves the streak counter unchanged).
3. WHEN Resurrection occurs, THE Pet_Engine SHALL restore the pet to the alive state with Health set to a defined positive baseline value and other Stats restored to defined baseline values.
4. WHEN a day in the streak is missed or a Check_In is reversed such that a day is no longer a Full_Habit_Day, THE Pet_Engine SHALL reset the consecutive-day counter for Resurrection to the length of the remaining unbroken streak.
5. WHEN Resurrection is evaluated for event logs with zero, one, or two consecutive qualifying Full_Habit_Days, THE Pet_Engine SHALL keep the pet in Ghost_State.
6. THE Pet_Engine SHALL define the resurrection baseline Stat values as fixed constants in the public API.

### Requirement 8: Recomputation and Idempotency

**User Story:** As a developer, I want recomputation to be safe and stable, so that I can re-render or re-run the engine at any time.

#### Acceptance Criteria

1. WHEN the Pet_Engine recomputes Pet_State from the same Event_Log, query timestamp, and Timezone_Offset multiple times, THE Pet_Engine SHALL return equal results each time (recomputation idempotency).
2. WHEN events are appended to the Event_Log, THE Pet_Engine SHALL produce the same Pet_State for query timestamps earlier than the earliest appended event's timestamp as before the append (append-only stability of past queries; fast-check property: for query time T < timestamp of every newly appended event, state before append equals state after append).
3. THE Pet_Engine SHALL expose only pure functions; THE Pet_Engine SHALL perform no side effects, no I/O, and no use of the current wall-clock time inside computation (the query timestamp and Timezone_Offset are always explicit inputs).
4. WHEN any Pet_Event in the log is malformed (missing timestamp, unknown event type, non-chronological order), THEN THE Pet_Engine SHALL return a descriptive validation error identifying the offending event.

### Requirement 9: Testability (Property-Based)

**User Story:** As a developer, I want the engine testable with fast-check, so that invariants are verified over random inputs.

#### Acceptance Criteria

1. THE Pet_Engine SHALL be testable with fast-check property-based tests over generated event logs.
2. WHEN random valid event logs are generated and computed, THE Pet_Engine SHALL satisfy: determinism (equal outputs for equal inputs including Timezone_Offset), stat clamping to [0, 100], and recomputation idempotency.
3. WHEN random valid event logs are generated, THE Pet_Engine SHALL satisfy the reversal round-trip property (log with reversed check-in equals log without it, at query timestamps after the reversal) and the decay decomposition property (one-step t0→t2 equals composed t0→t1 and t1→t2).
4. WHEN event logs with out-of-order timestamps are generated, THEN THE Pet_Engine SHALL report a validation error rather than produce a Pet_State.
5. WHEN random valid event logs are generated, THE Pet_Engine SHALL satisfy: habit count remains in [1, 3] at every point in the log, Full_Habit_Day evaluation uses the day's Active_Habit_Set, and the check-in stat deltas equal the public Check_In constants subject to clamping.

### Requirement 10: Pet Creation and Habits

**User Story:** As a player, I want my pet to hatch with known starting stats and habits, so that the game starts from a well-defined state.

#### Acceptance Criteria

1. WHEN a PetCreated event is appended (hatch), THE Pet_Engine SHALL initialize hunger, happiness, health, and energy each to exactly 80 (fast-check property: after a log containing only a PetCreated event, all four Stats equal 80).
2. WHEN a PetCreated event is appended, THE Pet_Engine SHALL define the pet's initial Active_Habit_Set containing between 1 and 3 habits, as specified in the PetCreated payload.
3. WHEN a HabitAdded event is appended, THE Pet_Engine SHALL add the referenced habit to the Active_Habit_Set from the event's timestamp onward.
4. WHEN a HabitRemoved event is appended, THE Pet_Engine SHALL remove the referenced habit from the Active_Habit_Set from the event's timestamp onward.
5. THE Pet_Engine SHALL maintain an Active_Habit_Set of size between 1 and 3 at all times; IF a HabitAdded event would raise the set size above 3 or a HabitRemoved event would lower the set size below 1, THEN THE Pet_Engine SHALL reject the event as invalid (fast-check property: for every valid generated log and every query time, the size of the Active_Habit_Set is in [1, 3]).
6. WHEN a Full_Habit_Day is evaluated, THE Pet_Engine SHALL evaluate the day against the Active_Habit_Set active on that day, where habits added or removed via HabitAdded/HabitRemoved events take effect according to those events' timestamps (fast-check property: a day is a Full_Habit_Day if and only if every habit in that day's Active_Habit_Set has an Active_Check_In on that day).
7. IF a Check_In, HabitAdded, or HabitRemoved event appears before the PetCreated event, THEN THE Pet_Engine SHALL reject the log as invalid (PetCreated is the first event).

### Requirement 11: Check-In Effects

**User Story:** As a player, I want each check-in to have a fixed, known effect on my pet's stats, so that care is predictable.

#### Acceptance Criteria

1. THE Pet_Engine SHALL define the check-in stat effects as public named constants: CHECK_IN_HUNGER_GAIN = 25, CHECK_IN_HAPPINESS_GAIN = 15, CHECK_IN_HEALTH_GAIN = 10, CHECK_IN_ENERGY_GAIN = 10.
2. WHEN an Active_Check_In is applied, THE Pet_Engine SHALL add CHECK_IN_HUNGER_GAIN to hunger, CHECK_IN_HAPPINESS_GAIN to happiness, CHECK_IN_HEALTH_GAIN to health, and CHECK_IN_ENERGY_GAIN to energy, each clamped to [0, 100].
3. WHEN a Computation crosses exactly one new Active_Check_In with no other stat changes, THE Pet_Engine SHALL produce stat deltas equal to the check-in constants subject to clamping (fast-check property: for arbitrary pre-stats in [0, 100], post-stats equal min(100, pre + constant) per Stat, and the delta equals the constant whenever pre + constant <= 100).

## Change Log

| Date | Description |
|------|-------------|
| 2026-12-01 | Initial requirements document for pet-engine |
| 2026-12-02 | Amendments: PetCreated/HabitAdded/HabitRemoved events with 1–3 habit set; public check-in effect constants; Timezone_Offset as explicit Computation input; query-time event filtering (ts <= query time); decomposition property replacing interval-additivity; gentle decay (no Ghost_State before 72h, health decays only at hunger/happiness 0); resurrection streak strictly after Ghost_Entry_Day with paused days neutral; re-check-in after reversal; fast-check properties for all amended criteria |
