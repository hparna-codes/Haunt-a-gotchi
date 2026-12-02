/**
 * Chronological fold and state machine (Requirements 4.1, 5.1-5.6,
 * 6.1-6.5, 7.1-7.5, 3.4).
 *
 * The fold walks a merged, strictly increasing sequence of time points -
 * event timestamps, local midnights, and the computed ghost (health-zero)
 * instant - carrying a fully serializable accumulator. Because decay is
 * exact and compositional (see decay.ts) and the accumulator is
 * self-contained, folding t0 -> t1 and then continuing from the t1 state
 * to t2 is identical to one fold t0 -> t2 (Requirement 4.3 / Property 7).
 *
 * Semantics implemented here:
 * - Decay runs only while alive and unpaused (Requirement 4.1).
 * - Pause freezes everything time-based; stats inside [pause, resume] are
 *   the stats at pause start (Requirements 5.1-5.4), so check-in gains are
 *   not applied while paused (the check-in is still recorded for day
 *   evaluation).
 * - Health 0 while alive => ghost; stats freeze (Requirements 6.1, 6.2).
 * - Check-ins while ghost change no stats, only the streak (Req 6.5).
 * - Days are evaluated at each local midnight with union-semantics day
 *   habit sets; a day overlapping a pause is neutral unless it is a
 *   Full_Habit_Day; the resurrection streak counts only days strictly
 *   after the ghost-entry day (Requirements 7.1, 7.2, 7.4).
 * - After the 3rd consecutive qualifying day the pet resurrects with
 *   RESURRECTION_BASELINE (Requirements 7.3, 7.6).
 */

import {
  dayIndex,
  dayStartTs,
  localMidnightsBetween,
} from './calendar';
import {
  CHECK_IN_GAINS,
  HATCH_STATS,
  RESURRECTION_BASELINE,
} from './constants';
import {
  MAX_SCALED,
  SCALE,
  decayScaled,
  fromScaled,
  healthZeroTs,
  toScaled,
  type ScaledStats,
} from './decay';
import type { CheckInId, PetEvent, PetState, Stats } from './types';

/** A habit's activation interval [from, to). `to: null` = still active. */
export interface HabitInterval {
  habitId: string;
  from: number;
  to: number | null;
}

/** A recorded check-in with its local day. */
export interface CheckInRecord {
  id: CheckInId;
  habitId: string;
  ts: number;
  day: number;
  reversed: boolean;
}

/** A pause span [from, to). `to: null` = still paused. */
export interface PauseSpan {
  from: number;
  to: number | null;
}

/**
 * The internal fold accumulator. Everything needed to continue the fold
 * from any point in time lives here (no hidden state).
 */
export interface FoldState {
  /** Current fold position (UTC ms). */
  ts: number;
  /** Carried stats in scaled units, clamped to [0, MAX_SCALED]. */
  stats: ScaledStats;
  alive: boolean;
  ghostEntryDay: number | null;
  paused: boolean;
  /** Consecutive qualifying days since ghost entry (resurrection progress). */
  streakDays: number;
  /** Consecutive full-habit non-neutral days (shown while alive). */
  displayStreak: number;
  resurrected: boolean;
  habitIntervals: HabitInterval[];
  checkIns: CheckInRecord[];
  pauseSpans: PauseSpan[];
}

function cloneState(s: FoldState): FoldState {
  return {
    ...s,
    stats: { ...s.stats },
    habitIntervals: s.habitIntervals.map((iv) => ({ ...iv })),
    checkIns: s.checkIns.map((c) => ({ ...c })),
    pauseSpans: s.pauseSpans.map((p) => ({ ...p })),
  };
}

/** Apply an event's effect at the current fold position. */
function applyEvent(
  s: FoldState,
  ev: PetEvent,
  tz: number,
  reversedIds: ReadonlySet<string>,
): void {
  switch (ev.type) {
    case 'CheckIn': {
      // A reversed check-in is absent from all computations: record it
      // already reversed and never apply its gains (Requirement 3.4).
      const isReversed = reversedIds.has(ev.id);
      s.checkIns.push({
        id: ev.id,
        habitId: ev.habitId,
        ts: ev.ts,
        day: dayIndex(ev.ts, tz),
        reversed: isReversed,
      });
      // Stat gains apply only while alive and unpaused; ghost check-ins
      // only feed the streak (Requirements 5.4, 6.5).
      if (!isReversed && s.alive && !s.paused) {
        s.stats.hunger = Math.min(
          MAX_SCALED,
          s.stats.hunger + CHECK_IN_GAINS.hunger * SCALE,
        );
        s.stats.happiness = Math.min(
          MAX_SCALED,
          s.stats.happiness + CHECK_IN_GAINS.happiness * SCALE,
        );
        s.stats.health = Math.min(
          MAX_SCALED,
          s.stats.health + CHECK_IN_GAINS.health * SCALE,
        );
        s.stats.energy = Math.min(
          MAX_SCALED,
          s.stats.energy + CHECK_IN_GAINS.energy * SCALE,
        );
      }
      break;
    }
    case 'Reversal': {
      const ci = s.checkIns.find((c) => c.id === ev.reversesCheckInId);
      if (ci) ci.reversed = true; // redundant reversal: idempotent no-op
      break;
    }
    case 'HabitAdded': {
      s.habitIntervals.push({ habitId: ev.habitId, from: ev.ts, to: null });
      break;
    }
    case 'HabitRemoved': {
      const open = s.habitIntervals.find(
        (iv) => iv.habitId === ev.habitId && iv.to === null,
      );
      if (open) open.to = ev.ts;
      break;
    }
    case 'Pause': {
      if (!s.paused) {
        s.paused = true;
        s.pauseSpans.push({ from: ev.ts, to: null });
      }
      break;
    }
    case 'Resume': {
      if (s.paused) {
        s.paused = false;
        const open = s.pauseSpans.find((p) => p.to === null);
        if (open) open.to = ev.ts;
      }
      break;
    }
    case 'PetCreated':
      // Handled at initialisation; a later duplicate cannot survive the
      // validator.
      break;
  }
}

/** Resurrect: restore baseline stats, clear the ghost (Req 7.3, 7.6). */
function resurrect(s: FoldState): void {
  s.stats = toScaled(RESURRECTION_BASELINE);
  s.alive = true;
  s.resurrected = true;
  s.streakDays = 0;
}

/**
 * Evaluate the completed calendar day `D` for streak effects. Called at
 * the local midnight that ends day D. Union semantics: a habit belongs to
 * day D's set iff any of its activation intervals intersects the day.
 */
function evaluateDay(s: FoldState, D: number, tz: number): void {
  const ds = dayStartTs(D, tz);
  const de = dayStartTs(D + 1, tz);

  const dayHabits = new Set(
    s.habitIntervals
      .filter((iv) => iv.from < de && (iv.to === null || iv.to > ds))
      .map((iv) => iv.habitId),
  );
  if (dayHabits.size === 0) return; // cannot occur (set size >= 1 always)

  const activeToday = s.checkIns.filter(
    (c) => !c.reversed && c.day === D,
  );
  const full = [...dayHabits].every((h) =>
    activeToday.some((c) => c.habitId === h),
  );

  const overlapsPause = s.pauseSpans.some(
    (sp) => sp.from < de && (sp.to === null || sp.to > ds),
  );

  if (full) {
    // Full days count even when they overlap a pause.
    if (!s.alive && s.ghostEntryDay !== null && D > s.ghostEntryDay) {
      s.streakDays += 1;
      if (s.streakDays >= 3) resurrect(s); // at this midnight
    }
    s.displayStreak += 1;
  } else if (overlapsPause) {
    // Neutral day: neither increments nor resets (Requirement 7.2).
  } else {
    if (!s.alive && s.ghostEntryDay !== null && D > s.ghostEntryDay) {
      s.streakDays = 0;
    }
    s.displayStreak = 0;
  }
}

/**
 * The timeline walk. `events` must all have `ts <= queryTime` and
 * `ts > s.ts` is required except for events exactly at `s.ts` that have
 * not been applied yet.
 */
function advance(
  state: FoldState,
  events: PetEvent[],
  queryTime: number,
  tz: number,
  reversedIds: ReadonlySet<string>,
): FoldState {
  const s = state;
  let i = 0;

  // Apply any events at or before the current position.
  const flush = () => {
    while (i < events.length && events[i]!.ts <= s.ts) {
      applyEvent(s, events[i]!, tz, reversedIds);
      i += 1;
    }
  };
  flush();

  while (s.ts < queryTime) {
    const evTs = i < events.length ? events[i]!.ts : Infinity;
    const mid =
      localMidnightsBetween(s.ts, queryTime, tz)[0] ?? Infinity;

    // Ghost candidate: when health reaches 0 given no events before it.
    let ghostTs = Infinity;
    if (s.alive && !s.paused) {
      const g = healthZeroTs(s.stats, s.ts);
      if (g > s.ts) ghostTs = g;
    }

    const next = Math.min(evTs, mid, ghostTs, queryTime);

    if (s.alive && !s.paused) {
      s.stats = decayScaled(s.stats, s.ts, next);
    }
    s.ts = next;

    // Events at `next` apply before the ghost check: a check-in at the
    // exact ghost instant can still save the pet.
    flush();

    if (s.alive && s.stats.health <= 0) {
      s.alive = false;
      s.ghostEntryDay = dayIndex(s.ts, tz);
    }

    // Day evaluation at the crossed midnight. A check-in stamped exactly
    // at the midnight belongs to the new day, so filtering by `c.day === D`
    // keeps the completed day's set unaffected.
    if (mid !== Infinity && next === mid) {
      evaluateDay(s, dayIndex(next, tz) - 1, tz);
    }
  }

  return s;
}

/** Run the fold over a validated log. `events[0]` must be the PetCreated. */
export function runFold(
  events: PetEvent[],
  queryTime: number,
  tz: number,
): FoldState {
  const created = events[0]!;
  if (created.type !== 'PetCreated') {
    throw new Error('runFold: first event must be PetCreated');
  }
  const s: FoldState = {
    ts: created.ts,
    stats: toScaled(HATCH_STATS),
    alive: true,
    ghostEntryDay: null,
    paused: false,
    streakDays: 0,
    displayStreak: 0,
    resurrected: false,
    habitIntervals: created.habitIds.map((h) => ({
      habitId: h,
      from: created.ts,
      to: null,
    })),
    checkIns: [],
    pauseSpans: [],
  };
  const reversedIds = new Set(
    events
      .filter((e): e is Extract<PetEvent, { type: 'Reversal' }> => e.type === 'Reversal')
      .map((e) => e.reversesCheckInId),
  );
  return advance(s, events.slice(1), queryTime, tz, reversedIds);
}

/**
 * Continue a previously computed fold. `furtherEvents` must all have
 * `ts > state.ts` (or exactly `ts === state.ts` if not yet applied) and
 * `ts <= queryTime`. Used by the decomposition property (Property 7).
 */
export function continueFold(
  state: FoldState,
  furtherEvents: PetEvent[],
  queryTime: number,
  tz: number,
): FoldState {
  const reversedIds = new Set<string>([
    ...state.checkIns.filter((ci) => ci.reversed).map((ci) => ci.id),
    ...furtherEvents
      .filter((e): e is Extract<PetEvent, { type: 'Reversal' }> => e.type === 'Reversal')
      .map((e) => e.reversesCheckInId),
  ]);
  return advance(cloneState(state), furtherEvents, queryTime, tz, reversedIds);
}

function clamp(v: number): number {
  return Math.min(100, Math.max(0, v));
}

/** Build the public PetState snapshot from a terminal fold state. */
export function emitPetState(s: FoldState, queryTime: number): PetState {
  const raw: Stats = fromScaled(s.stats);
  const activeHabitIds = s.habitIntervals
    .filter((iv) => iv.to === null)
    .map((iv) => iv.habitId);
  return {
    asOf: queryTime,
    stats: {
      hunger: clamp(raw.hunger),
      happiness: clamp(raw.happiness),
      health: clamp(raw.health),
      energy: clamp(raw.energy),
    },
    alive: s.alive,
    ghostEntryDay: s.ghostEntryDay,
    paused: s.paused,
    activeHabitIds,
    streak: {
      currentStreak: s.alive ? s.displayStreak : s.streakDays,
      daysToResurrection: s.alive
        ? 0
        : Math.max(0, 3 - s.streakDays),
    },
  };
}

