// Shared types for the pet engine.
// Timestamps (`ts`) are UTC epoch milliseconds. The engine reads no wall-clock;
// the query timestamp and timezone offset are always explicit inputs.

// ---------- Identifiers ----------
export type HabitId = string;
export type CheckInId = string;

// ---------- Events (append-only log) ----------
export type PetEvent =
  | { type: 'PetCreated'; ts: number; habitIds: HabitId[] } // 1-3 habits
  | { type: 'HabitAdded'; ts: number; habitId: HabitId }
  | { type: 'HabitRemoved'; ts: number; habitId: HabitId }
  | { type: 'CheckIn'; ts: number; habitId: HabitId; id: CheckInId }
  | { type: 'Reversal'; ts: number; reversesCheckInId: CheckInId }
  | { type: 'Pause'; ts: number }
  | { type: 'Resume'; ts: number };

export interface EventLog {
  events: PetEvent[]; // append-only, strictly non-decreasing ts
}

// ---------- Output ----------
export interface Stats {
  hunger: number; // [0, 100]
  happiness: number; // [0, 100]
  health: number; // [0, 100]
  energy: number; // [0, 100]
}

export interface DayStreakInfo {
  currentStreak: number; // consecutive full-habit days (post-ghost-entry, non-neutral)
  daysToResurrection: number; // 3 - currentStreak while ghost, else 0
}

export interface PetState {
  asOf: number; // query timestamp (UTC ms)
  stats: Stats;
  alive: boolean; // false while ghost
  ghostEntryDay: number | null; // local day index, null if never ghost
  paused: boolean;
  activeHabitIds: HabitId[]; // active at query time, size 1-3
  streak: DayStreakInfo;
}

// ---------- Errors ----------
// The EngineError union lives in ./errors (task 2.2); re-exported here so
// `import { EngineError } from './types'` keeps working.
export type {
  EngineError,
  ValidationEngineError,
  InvalidLogEngineError,
} from './errors';
export { isEngineError } from './errors';
