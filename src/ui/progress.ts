// Progression: XP, levels, evolution, daily discoveries and challenges.
// Everything here is a pure function of the event log (via Memory) plus the
// small PlayState, so rewards can't be duplicated and undoing a check-in also
// undoes what it earned. Daily content is seeded by the local day, never by
// Math.random(), so it is the same on every reload and can't be re-rolled.

import type { HabitDef, Memory, Pet, PlayState } from './store';

/* ---------------- XP & levels ---------------- */

export const XP_PER_CHECKIN = 20;
export const XP_PER_FULL_DAY = 30;
export const XP_PER_RESURRECTION = 50;
export const XP_PER_INTERACTION = 5; // first time each interaction is done on a given day

export function totalXp(memory: Memory, play: PlayState): number {
  return memory.totalCheckIns * XP_PER_CHECKIN + memory.fullDays * XP_PER_FULL_DAY + memory.resurrected * XP_PER_RESURRECTION + play.bonusXp;
}

/** Cumulative XP needed to reach `level` (level 1 = 0). Gentle curve: ~2-3 days to L3, ~10 to L6. */
export const xpForLevel = (level: number) => 40 * level * (level - 1);

export function levelInfo(xp: number) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  return { level, xp, into: xp - from, need: to - from, pct: (xp - from) / (to - from) };
}

/* ---------------- Evolution ---------------- */

export type Species = 'scholar' | 'circuit' | 'wisp' | 'dream' | 'aurora';
export const EVOLVE_AT = [3, 6]; // levels for stage 1 and stage 2

const CATEGORY: Record<string, Species> = {
  study: 'scholar',
  read: 'scholar',
  journal: 'scholar',
  code: 'circuit',
  walk: 'wisp',
  exercise: 'wisp',
  water: 'dream',
  sleep: 'dream',
};

export const SPECIES_INFO: Record<Species, { name: [string, string, string]; desc: string; personality: string }> = {
  scholar: { name: ['Sprout', 'Book Wisp', 'Scholar Spirit'], desc: 'Raised on study, reading and writing.', personality: 'Thoughtful and a bit nerdy.' },
  circuit: { name: ['Sprout', 'Byte Bug', 'Circuit Phantom'], desc: 'Raised on code.', personality: 'Curious and loves puzzles.' },
  wisp: { name: ['Sprout', 'Trail Wisp', 'Forest Guardian'], desc: 'Raised on walks and workouts.', personality: 'Bouncy and outdoorsy.' },
  dream: { name: ['Sprout', 'Moon Drop', 'Dream Keeper'], desc: 'Raised on rest and hydration.', personality: 'Calm and cozy.' },
  aurora: { name: ['Sprout', 'Little Glow', 'Aurora Spirit'], desc: 'Raised on a balance of everything.', personality: 'Warm and well-rounded.' },
};

export function speciesOf(memory: Memory): Species {
  const counts: Partial<Record<Species, number>> = {};
  let total = 0;
  for (const [habitId, n] of Object.entries(memory.perHabit)) {
    const sp = CATEGORY[habitId];
    if (!sp) continue;
    counts[sp] = (counts[sp] ?? 0) + n;
    total += n;
  }
  const top = (Object.entries(counts) as [Species, number][]).sort((a, b) => b[1] - a[1])[0];
  return top && total > 0 && top[1] / total >= 0.5 ? top[0] : 'aurora';
}

export const stageOf = (level: number) => (level >= EVOLVE_AT[1]! ? 2 : level >= EVOLVE_AT[0]! ? 1 : 0);

/** Small stable string hash (FNV-1a). */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Rare "shiny" variant: fixed at hatch (1 in 12), cannot be bought or re-rolled. */
export const isShiny = (pet: Pet) => hash(`shiny:${pet.log[0]?.ts ?? 0}`) % 12 === 0;

/* ---------------- Daily discovery ---------------- */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/** Which rarity today's free discovery has: deterministic per pet + day (no payment, no re-rolls). */
export function discoveryRarity(petSeed: number, day: number): Rarity {
  const r = hash(`disc:${petSeed}:${day}`) % 100;
  return r < 50 ? 'common' : r < 75 ? 'uncommon' : r < 90 ? 'rare' : r < 98 ? 'epic' : 'legendary';
}

/** Where today's sparkle hides in the scene (percent from left). */
export const discoverySpot = (petSeed: number, day: number) => 12 + (hash(`spot:${petSeed}:${day}`) % 70);

/* ---------------- Daily & weekly challenges ---------------- */

export interface Challenge {
  id: string;
  title: string;
  desc: string;
  progress: number;
  goal: number;
}

export function dailyChallenge(day: number, habits: HabitDef[], memory: Memory, actsToday: string[], firstCheckInHour: number | null): Challenge {
  const doneToday = (memory.dayHabits[day] ?? []).filter((id) => habits.some((h) => h.id === id)).length;
  const pool: Challenge[] = [
    { id: 'early', title: 'Early bird', desc: 'Clear a mission before noon.', progress: firstCheckInHour !== null && firstCheckInHour < 12 ? 1 : 0, goal: 1 },
    { id: 'double', title: 'Double up', desc: 'Clear 2 missions today.', progress: Math.min(doneToday, 2), goal: Math.min(2, habits.length) },
    { id: 'full', title: 'Full clear', desc: 'Clear every mission today.', progress: doneToday, goal: habits.length },
    { id: 'friends', title: 'Best friends', desc: 'Feed, play, pet and talk with your pet.', progress: actsToday.length, goal: 4 },
    { id: 'chat', title: 'Catch up', desc: 'Talk to your pet and clear a mission.', progress: (actsToday.includes('talk') ? 1 : 0) + (doneToday > 0 ? 1 : 0), goal: 2 },
  ];
  return pool[hash(`challenge:${day}`) % pool.length]!;
}

export const CHALLENGE_REWARD = { coins: 25, xp: 40 };
export const WEEKLY_REWARD = { coins: 100, xp: 100 };
export const WEEKLY_GOAL = 4; // perfect days in a week (Mon-Sun, local)

/** Local week key: index of the Monday that starts the week containing `day` (day 0 = Thu 1 Jan 1970). */
export const weekOf = (day: number) => Math.floor((day + 3) / 7);
export function perfectDaysThisWeek(memory: Memory, day: number): number {
  const w = weekOf(day);
  return memory.fullDayList.filter((d) => weekOf(d) === w).length;
}

export const WELCOME_GIFT = 15; // coins, once per day, never scaled by absence
