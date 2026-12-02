// UI-side persistence and helpers. The engine stays pure; this layer owns
// the wall clock, localStorage, and the demo "time machine" offset.

import type { PetEvent, Stats } from '../engine';

export interface HabitDef {
  id: string;
  label: string;
  emoji: string;
}

export interface Pet {
  name: string;
  habits: HabitDef[];
  log: PetEvent[];
  /** UI-observed life milestones (older saves may not have this). */
  lives?: { ghosted: number; resurrected: number };
}

/** Facts the pet "remembers", derived only from the real event log. */
export interface Memory {
  daysTogether: number;
  totalCheckIns: number;
  perHabit: Record<string, number>;
  favoriteHabitId: string | null;
  fullDays: number;
  missedYesterday: string[]; // habit ids not done yesterday (only if pet existed all of yesterday)
  consistency: number; // fullDays / days lived
  personality: 'cheerful' | 'curious' | 'sassy';
  ghosted: number;
  resurrected: number;
  today: number; // local day index
  dayHabits: Record<number, string[]>; // local day -> habit ids done that day
  fullDayList: number[]; // local days on which every then-active habit was done
}

export function buildMemory(pet: Pet, now: number, tz: number, activeIds?: string[]): Memory {
  const created = pet.log[0]?.ts ?? now;
  const reversed = new Set(pet.log.flatMap((e) => (e.type === 'Reversal' && e.ts <= now ? [e.reversesCheckInId] : [])));
  const byDay = new Map<number, Set<string>>();
  const perHabit: Record<string, number> = {};
  let total = 0;
  for (const e of pet.log) {
    if (e.type !== 'CheckIn' || e.ts > now || reversed.has(e.id)) continue;
    total++;
    perHabit[e.habitId] = (perHabit[e.habitId] ?? 0) + 1;
    const d = localDay(e.ts, tz);
    if (!byDay.has(d)) byDay.set(d, new Set());
    byDay.get(d)!.add(e.habitId);
  }
  const ids = activeIds ?? pet.habits.map((h) => h.id);
  // Habit activation intervals, so each day is judged against the habits active
  // that day (same union rule as the engine), not today's list.
  const spans: { id: string; from: number; to: number }[] = [];
  const open = new Map<string, number>();
  for (const e of pet.log) {
    if (e.ts > now) break;
    if (e.type === 'PetCreated') e.habitIds.forEach((id) => open.set(id, e.ts));
    if (e.type === 'HabitAdded') open.set(e.habitId, e.ts);
    if (e.type === 'HabitRemoved' && open.has(e.habitId)) {
      spans.push({ id: e.habitId, from: open.get(e.habitId)!, to: e.ts });
      open.delete(e.habitId);
    }
  }
  open.forEach((from, id) => spans.push({ id, from, to: Infinity }));
  const habitsOnDay = (d: number) => {
    const start = d * 86_400_000 - tz * 60_000;
    const end = start + 86_400_000;
    return [...new Set(spans.filter((s) => s.from < end && s.to >= start).map((s) => s.id))];
  };
  const fullDayList = [...byDay].filter(([d, s]) => habitsOnDay(d).every((id) => s.has(id))).map(([d]) => d);
  const fullDays = fullDayList.length;
  const today = localDay(now, tz);
  const hatchDay = localDay(created, tz);
  const daysTogether = Math.max(0, today - hatchDay);
  const yesterday = byDay.get(today - 1) ?? new Set<string>();
  const missedYesterday = hatchDay < today - 1 ? ids.filter((id) => !yesterday.has(id)) : [];
  const fav = Object.entries(perHabit).sort((a, b) => b[1] - a[1])[0];
  const consistency = fullDays / Math.max(1, daysTogether + 1);
  return {
    daysTogether,
    totalCheckIns: total,
    perHabit,
    favoriteHabitId: fav ? fav[0] : null,
    fullDays,
    missedYesterday,
    consistency,
    personality: consistency >= 0.6 ? 'cheerful' : consistency >= 0.3 ? 'curious' : 'sassy',
    ghosted: pet.lives?.ghosted ?? 0,
    resurrected: pet.lives?.resurrected ?? 0,
    today,
    fullDayList,
    dayHabits: Object.fromEntries([...byDay].map(([d, set]) => [d, [...set]])),
  };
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
  music: boolean;
  timeOffsetMs: number;
  /** Shop state: owned item ids, equipped accessory/scene, coins spent so far. */
  shop: { owned: string[]; accessory: string | null; scene: string; spent: number };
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
  const empty: SaveData = {
    pet: null,
    graveyard: [],
    sound: true,
    music: false,
    timeOffsetMs: 0,
    shop: { owned: ['garden', 'bedroom'], accessory: null, scene: 'garden', spent: 0 },
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return { ...empty, ...parsed, shop: { ...empty.shop, ...(parsed.shop ?? {}) } };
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

export const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
