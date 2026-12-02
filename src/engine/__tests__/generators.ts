/**
 * fast-check generators for the pet engine test suite.
 *
 * The core asset is `arbValidLog`: a stateful, chronological builder whose
 * output is valid by construction - it tracks exactly the invariants the
 * validator enforces (habit set size 1-3, one active check-in per habit per
 * local day, check-ins only for active habits, reversals only for known
 * check-ins, idempotent pause/resume).
 *
 * Timestamps live in a bounded ~30-day window around 2026-01-01 UTC so
 * decay / ghost / resurrection scenarios can develop while runs stay fast.
 */

import fc from 'fast-check';
import { MS_PER_DAY, dayIndex } from '../calendar';
import type { PetEvent } from '../types';

/** Pool of habit ids used by the log builders (disjoint from check-in ids). */
export const HABIT_POOL = ['a', 'b', 'c', 'd', 'e'] as const;

export const arbHabitId = fc.constantFrom(...HABIT_POOL);
export const arbCheckInId = fc
  .integer({ min: 0, max: 9_999 })
  .map((n) => `c${n}`);

/** Valid timezone offsets in minutes: [-720, 840]. */
export const arbTzOffset = fc.integer({ min: -720, max: 840 });

const BASE_TS = 1_767_225_600_000; // 2026-01-01T00:00:00Z
const WINDOW_MS = 30 * MS_PER_DAY;

/** Timestamps inside a bounded 30-day window. */
export const arbTs = fc.integer({ min: BASE_TS, max: BASE_TS + WINDOW_MS });

export interface ValidLogBundle {
  log: PetEvent[];
  queryTime: number;
  tzOffsetMinutes: number;
}

/** One step of the stateful log builder. */
interface Intent {
  kind: 'checkin' | 'reverse' | 'add' | 'remove' | 'pause' | 'resume';
  h: number;
  deltaMs: number;
}

const arbIntent: fc.Arbitrary<Intent> = fc.record({
  kind: fc.constantFrom(
    'checkin' as const,
    'reverse' as const,
    'add' as const,
    'remove' as const,
    'pause' as const,
    'resume' as const,
  ),
  h: fc.nat(4),
  deltaMs: fc.integer({ min: 1, max: 24 * 3_600_000 }),
});

interface BuildOptions {
  tz: number;
  startTs: number;
  habitCount: number;
  perm: number;
  intents: Intent[];
  extraQuery: number;
}

/**
 * Stateful, chronological builder: every emitted event is valid against
 * the validator's rules at the moment of emission.
 */
function buildValidLog(opts: BuildOptions): ValidLogBundle {
  const { tz, startTs, habitCount, perm, intents, extraQuery } = opts;
  const rotated = HABIT_POOL.map(
    (_, i) => HABIT_POOL[(i + perm) % HABIT_POOL.length]!,
  );
  const initial = rotated.slice(0, habitCount);

  const events: PetEvent[] = [
    { type: 'PetCreated', ts: startTs, habitIds: [...initial] },
  ];
  const active = new Set<string>(initial);
  // `${habit}|${day}` keys holding a not-yet-reversed check-in.
  const activeKey = new Set<string>();
  const known: {
    id: string;
    habit: string;
    day: number;
    reversed: boolean;
  }[] = [];
  let counter = 0;
  let paused = false;
  let cursor = startTs;

  for (const it of intents) {
    cursor += it.deltaMs;
    switch (it.kind) {
      case 'checkin': {
        const arr = [...active];
        if (arr.length === 0) break;
        const habit = arr[it.h % arr.length]!;
        const day = dayIndex(cursor, tz);
        const key = `${habit}|${day}`;
        if (!activeKey.has(key)) {
          const id = `c${counter++}`;
          events.push({ type: 'CheckIn', ts: cursor, habitId: habit, id });
          activeKey.add(key);
          known.push({ id, habit, day, reversed: false });
        }
        break;
      }
      case 'reverse': {
        const rev = known.filter((k) => !k.reversed);
        if (rev.length > 0) {
          const target = rev[it.h % rev.length]!;
          events.push({
            type: 'Reversal',
            ts: cursor,
            reversesCheckInId: target.id,
          });
          target.reversed = true;
          activeKey.delete(`${target.habit}|${target.day}`);
        }
        break;
      }
      case 'add': {
        if (active.size < 3) {
          const free = HABIT_POOL.filter((h) => !active.has(h));
          if (free.length > 0) {
            const habit = free[it.h % free.length]!;
            events.push({ type: 'HabitAdded', ts: cursor, habitId: habit });
            active.add(habit);
          }
        }
        break;
      }
      case 'remove': {
        if (active.size > 1) {
          const arr = [...active];
          const habit = arr[it.h % arr.length]!;
          events.push({ type: 'HabitRemoved', ts: cursor, habitId: habit });
          active.delete(habit);
        }
        break;
      }
      case 'pause': {
        if (!paused) {
          events.push({ type: 'Pause', ts: cursor });
          paused = true;
        }
        break;
      }
      case 'resume': {
        if (paused) {
          events.push({ type: 'Resume', ts: cursor });
          paused = false;
        }
        break;
      }
    }
  }

  const lastTs = events[events.length - 1]!.ts;
  return {
    log: events,
    queryTime: lastTs + extraQuery,
    tzOffsetMinutes: tz,
  };
}

/** A fully valid log, valid by construction. */
export const arbValidLog: fc.Arbitrary<ValidLogBundle> = fc
  .record({
    tz: arbTzOffset,
    startTs: fc.integer({ min: BASE_TS, max: BASE_TS + 20 * MS_PER_DAY }),
    habitCount: fc.integer({ min: 1, max: 3 }),
    perm: fc.nat(119),
    intents: fc.array(arbIntent, { maxLength: 40 }),
    extraQuery: fc.integer({ min: 0, max: 3 * MS_PER_DAY }),
  })
  .map((o) =>
    buildValidLog({
      tz: o.tz,
      startTs: o.startTs,
      habitCount: o.habitCount,
      perm: o.perm,
      intents: o.intents,
      extraQuery: o.extraQuery,
    }),
  );

/**
 * A ghost log: PetCreated, then a long gap well past the ~128 h ghost
 * threshold (no care at all), then daily full check-ins for several days
 * to drive the resurrection streak.
 */
export const arbValidLogGhost: fc.Arbitrary<ValidLogBundle> = fc
  .record({
    tz: arbTzOffset,
    startTs: fc.integer({ min: BASE_TS, max: BASE_TS + 20 * MS_PER_DAY }),
    habitCount: fc.integer({ min: 1, max: 2 }),
    careDays: fc.integer({ min: 3, max: 6 }),
    extraQuery: fc.integer({ min: 0, max: 2 * MS_PER_DAY }),
  })
  .map(({ tz, startTs, habitCount, careDays, extraQuery }) => {
    const habits = ['a', 'b'].slice(0, habitCount);
    const events: PetEvent[] = [
      { type: 'PetCreated', ts: startTs, habitIds: [...habits] },
    ];
    let t = startTs + 150 * 3_600_000; // well past ghost threshold
    for (let d = 0; d < careDays; d++) {
      t += 24 * 3_600_000; // exactly one local day per step for any tz
      habits.forEach((h, i) => {
        events.push({
          type: 'CheckIn',
          ts: t + i * 3_600_000,
          habitId: h,
          id: `g${d}-${i}`,
        });
      });
    }
    const lastTs = events[events.length - 1]!.ts;
    return { log: events, queryTime: lastTs + extraQuery, tzOffsetMinutes: tz };
  });

/** Habit ids active at the end of a (valid) log. */
export function activeHabitsAtEnd(log: PetEvent[]): string[] {
  const first = log[0];
  const active = new Set<string>(
    first !== undefined && first.type === 'PetCreated' ? first.habitIds : [],
  );
  for (const ev of log.slice(1)) {
    if (ev.type === 'HabitAdded') active.add(ev.habitId);
    else if (ev.type === 'HabitRemoved') active.delete(ev.habitId);
  }
  return [...active];
}

/** The four corruptions used by Property 19. */
export type Corruption = 'swap' | 'delete-ts' | 'unknown-type' | 'prepend';

export const EXPECTED_REASON: Record<Corruption, string> = {
  'swap': 'event out of chronological order',
  'delete-ts': 'missing or non-numeric ts',
  'unknown-type': 'unknown event type',
  'prepend': 'log must begin with PetCreated',
};

/**
 * A valid log corrupted in exactly one way. The query time covers the whole
 * log, so the corruption is always visible to the validator.
 */
export const arbMalformedLog: fc.Arbitrary<
  ValidLogBundle & { corruption: Corruption }
> = fc
  .record({
    small: fc.record({
      tz: arbTzOffset,
      startTs: fc.integer({ min: BASE_TS, max: BASE_TS + 20 * MS_PER_DAY }),
      habitCount: fc.integer({ min: 1, max: 3 }),
      perm: fc.nat(119),
      intents: fc.array(arbIntent, { maxLength: 6 }),
      extraQuery: fc.integer({ min: 0, max: 3 * MS_PER_DAY }),
    }),
    corruption: fc.constantFrom(
      'swap' as const,
      'delete-ts' as const,
      'unknown-type' as const,
      'prepend' as const,
    ),
    idx: fc.nat(50),
  })
  .map(({ small, corruption, idx }) => {
    const built = buildValidLog({
      tz: small.tz,
      startTs: small.startTs,
      habitCount: small.habitCount,
      perm: small.perm,
      intents: small.intents,
      extraQuery: small.extraQuery,
    });
    const events = [...built.log];
    // Guarantee at least three events so every corruption has a target.
    if (events.length < 3) {
      const lastTs = (events[events.length - 1] as { ts: number }).ts;
      const firstHabit = (events[0] as { habitIds: string[] }).habitIds[0]!;
      events.push({
        type: 'CheckIn',
        ts: lastTs + 3_600_000,
        habitId: firstHabit,
        id: 'extra',
      });
      events.push({ type: 'Pause', ts: lastTs + 7_200_000 });
    }
    const len = events.length;
    const bundle = {
      ...built,
      queryTime: Math.max(
        built.queryTime,
        (events[len - 1] as { ts: number }).ts,
      ),
    };
    if (corruption === 'swap' && len >= 3) {
      const i = 1 + (idx % (len - 2)); // adjacent pair, i >= 1
      [events[i], events[i + 1]] = [events[i + 1]!, events[i]!];
    } else if (corruption === 'delete-ts' && len >= 2) {
      const i = 1 + (idx % (len - 1));
      (events[i] as { ts?: number }).ts = undefined;
    } else if (corruption === 'unknown-type' && len >= 2) {
      const i = 1 + (idx % (len - 1));
      (events[i] as { type?: string }).type = 'Bogus';
    } else if (corruption === 'prepend') {
      const startTs = (events[0] as { ts: number }).ts;
      events.unshift({ type: 'Pause', ts: startTs - 1 });
    }
    return {
      log: events,
      queryTime: bundle.queryTime,
      tzOffsetMinutes: bundle.tzOffsetMinutes,
      corruption,
    };
  });

/**
 * A valid log plus extra events whose ts are all > queryTime, placed on
 * local days that cannot collide with any active check-in in the base log.
 */
export const arbFutureEvents: fc.Arbitrary<
  ValidLogBundle & { appended: PetEvent[] }
> = arbValidLog.map((b) => {
  const active = activeHabitsAtEnd(b.log);
  const t = b.queryTime + 48 * 3_600_000;
  const appended: PetEvent[] = active.map((h, i) => ({
    type: 'CheckIn' as const,
    ts: t + i * 3_600_000,
    habitId: h,
    id: `f${i}`,
  }));
  return { ...b, appended };
});

/** A Pause/Resume interval, optionally spanning whole days. */
export const arbPauseInterval = fc
  .record({
    start: fc.integer({ min: 0, max: 5 * MS_PER_DAY }),
    days: fc.integer({ min: 0, max: 4 }),
    hours: fc.integer({ min: 1, max: 23 }),
  })
  .map(({ start, days, hours }) => ({
    pauseTs: BASE_TS + start,
    resumeTs: BASE_TS + start + days * MS_PER_DAY + hours * 3_600_000,
  }));


