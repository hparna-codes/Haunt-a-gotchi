// UI-side persistence and helpers. The engine stays pure; this layer owns
// the wall clock, localStorage, and the demo "time machine" offset.

import type { PetEvent, PetState, Stats } from '../engine';

export interface HabitDef {
  id: string;
  label: string;
  emoji: string;
}

export interface Pet {
  name: string;
  habits: HabitDef[];
  log: PetEvent[];
}

export interface Grave {
  name: string;
  habits: HabitDef[];
  hatchedAt: number;
  endedAt: number;
  checkIns: number;
  finalStats: Stats;
  endedAsGhost: boolean;
}

export interface SaveData {
  pet: Pet | null;
  graveyard: Grave[];
  sound: boolean;
  timeOffsetMs: number;
}

const KEY = 'hag:v1';

export const HABIT_PRESETS: HabitDef[] = [
  { id: 'water', label: 'Drink water', emoji: '💧' },
  { id: 'study', label: 'Study', emoji: '📚' },
  { id: 'code', label: 'Code', emoji: '💻' },
  { id: 'walk', label: 'Walk', emoji: '🚶' },
  { id: 'exercise', label: 'Exercise', emoji: '🏋️' },
  { id: 'read', label: 'Read', emoji: '📖' },
  { id: 'sleep', label: 'Sleep on time', emoji: '🌙' },
  { id: 'journal', label: 'Journal', emoji: '✍️' },
];

export function loadSave(): SaveData {
  const empty: SaveData = { pet: null, graveyard: [], sound: true, timeOffsetMs: 0 };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return { ...empty, ...parsed };
  } catch {
    return empty;
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the session still works in memory.
  }
}

export const tzOffsetMinutes = (): number => -new Date().getTimezoneOffset();

const MS_PER_DAY = 86_400_000;
export const localDay = (ts: number, tz: number): number =>
  Math.floor((ts + tz * 60_000) / MS_PER_DAY);

/** Query time: real clock + demo offset, never earlier than the last event. */
export function effectiveNow(log: PetEvent[], timeOffsetMs: number): number {
  const last = log.length > 0 ? log[log.length - 1]!.ts : 0;
  return Math.max(Date.now() + timeOffsetMs, last);
}

/** Active (non-reversed) check-ins of today, keyed by habit id. */
export function todaysCheckIns(log: PetEvent[], now: number, tz: number): Map<string, string> {
  const reversed = new Set<string>();
  for (const e of log) {
    if (e.type === 'Reversal' && e.ts <= now) reversed.add(e.reversesCheckInId);
  }
  const today = localDay(now, tz);
  const out = new Map<string, string>();
  for (const e of log) {
    if (e.type === 'CheckIn' && e.ts <= now && !reversed.has(e.id) && localDay(e.ts, tz) === today) {
      out.set(e.habitId, e.id);
    }
  }
  return out;
}

export function countActiveCheckIns(log: PetEvent[]): number {
  const reversed = new Set(log.flatMap((e) => (e.type === 'Reversal' ? [e.reversesCheckInId] : [])));
  return log.filter((e) => e.type === 'CheckIn' && !reversed.has(e.id)).length;
}

export type Mood = 'happy' | 'sad' | 'sleepy' | 'paused' | 'ghost' | 'ghostHopeful';

export function moodOf(state: PetState): Mood {
  if (!state.alive) return state.streak.currentStreak > 0 ? 'ghostHopeful' : 'ghost';
  if (state.paused) return 'paused';
  const { hunger, happiness, energy, health } = state.stats;
  if (Math.min(hunger, happiness, health) < 30) return 'sad';
  if (energy < 30) return 'sleepy';
  return 'happy';
}

export const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
