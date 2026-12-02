// Key fast-check properties for the pet engine (from design.md).
// Feature: pet-engine, Properties 4, 5, 9, 13.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MS_PER_DAY, dayIndex, dayStartTs } from '../calendar';
import { isEngineError } from '../errors';
import { computePetState } from '../index';
import {
  activeHabitsAtEnd,
  arbTs,
  arbTzOffset,
  arbValidLog,
  arbValidLogGhost,
} from '../__tests__/generators';
import type { PetEvent, PetState } from '../types';

function stateOrThrow(
  log: PetEvent[],
  queryTime: number,
  tz: number,
): PetState {
  const res = computePetState(log, queryTime, tz);
  if (isEngineError(res)) {
    throw new Error(`unexpected EngineError: ${JSON.stringify(res)}`);
  }
  return res;
}

describe('Property 4: stat clamping invariant (Requirements 2.1-2.3, 9.2)', () => {
  it('every stat lies in [0, 100] for every generated log and query', () => {
    fc.assert(
      fc.property(
        fc.oneof(arbValidLog, arbValidLogGhost),
        (b) => {
          const res = computePetState(b.log, b.queryTime, b.tzOffsetMinutes);
          if (isEngineError(res)) {
            throw new Error(`valid log rejected: ${JSON.stringify(res)}`);
          }
          for (const v of Object.values(res.stats)) {
            expect(Number.isFinite(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(100);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('Property 5: reversal round-trip (Requirements 3.2, 3.4, 3.5, 9.3)', () => {
  const arbCase = arbValidLog.chain((b) => {
    const active = activeHabitsAtEnd(b.log);
    const lastTs = b.log[b.log.length - 1]!.ts;
    const tz = b.tzOffsetMinutes;
    // Put the check-in on the first local day strictly after the last
    // event's day, so the (habit, day) slot is guaranteed free.
    const cTs = Math.max(
      lastTs + 1,
      dayStartTs(dayIndex(lastTs, tz) + 1, tz) + 1,
    );
    const rTs = cTs + 1;
    const habit = active[0]!;
    return fc
      .integer({ min: 0, max: 3 * MS_PER_DAY })
      .map((offset) => ({ ...b, habit, cTs, rTs, T: rTs + offset }));
  });

  it('log + check-in + reversal equals log without them, for every T >= r', () => {
    fc.assert(
      fc.property(arbCase, ({ log, queryTime, tzOffsetMinutes, habit, cTs, rTs, T }) => {
        const withC: PetEvent[] = [
          ...log,
          { type: 'CheckIn', ts: cTs, habitId: habit, id: 'cx' },
          { type: 'Reversal', ts: rTs, reversesCheckInId: 'cx' },
        ];
        const base = stateOrThrow(log, T, tzOffsetMinutes);
        const roundTrip = stateOrThrow(withC, T, tzOffsetMinutes);
        expect(roundTrip).toStrictEqual(base);
      }),
      { numRuns: 100 },
    );
  });

  it('a second reversal of the same check-in is inert', () => {
    fc.assert(
      fc.property(arbCase, ({ log, tzOffsetMinutes, habit, cTs, rTs, T }) => {
        const once: PetEvent[] = [
          ...log,
          { type: 'CheckIn', ts: cTs, habitId: habit, id: 'cx' },
          { type: 'Reversal', ts: rTs, reversesCheckInId: 'cx' },
        ];
        const twice: PetEvent[] = [
          ...once,
          { type: 'Reversal', ts: rTs, reversesCheckInId: 'cx' },
        ];
        expect(stateOrThrow(twice, T, tzOffsetMinutes)).toStrictEqual(
          stateOrThrow(once, T, tzOffsetMinutes),
        );
      }),
      { numRuns: 100 },
    );
  });

  it('a fresh check-in for the same habit-day is accepted after the reversal', () => {
    fc.assert(
      fc.property(arbCase, ({ log, tzOffsetMinutes, habit, cTs, rTs }) => {
        const reCheckIn: PetEvent[] = [
          ...log,
          { type: 'CheckIn', ts: cTs, habitId: habit, id: 'cx' },
          { type: 'Reversal', ts: rTs, reversesCheckInId: 'cx' },
          { type: 'CheckIn', ts: rTs + 1, habitId: habit, id: 'recheck-1' },
        ];
        const res = computePetState(reCheckIn, rTs + 2, tzOffsetMinutes);
        expect(isEngineError(res)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 9: gentle decay, 72-hour guarantee (Requirement 4.5)', () => {
  it('from a lone PetCreated, alive and health > 0 for every query in the first 72 h', () => {
    fc.assert(
      fc.property(
        arbTzOffset,
        arbTs,
        fc.integer({ min: 0, max: 72 * 3_600_000 }),
        (tz, ts, offset) => {
          const log: PetEvent[] = [
            { type: 'PetCreated', ts, habitIds: ['a'] },
          ];
          const res = computePetState(log, ts + offset, tz);
          if (isEngineError(res)) {
            throw new Error(`unexpected EngineError: ${JSON.stringify(res)}`);
          }
          expect(res.alive).toBe(true);
          expect(res.stats.health).toBeGreaterThan(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('Property 13: ghost-entry-day exclusion / resurrection needs 3 days (Requirements 7.1, 7.5)', () => {
  it('with 0, 1, or 2 consecutive qualifying days the pet stays a ghost; 3 days resurrect', () => {
    fc.assert(
      fc.property(
        arbTzOffset,
        arbTs,
        fc.nat(3),
        (tz, ts0, n) => {
          const HOUR = 3_600_000;
          const events: PetEvent[] = [
            { type: 'PetCreated', ts: ts0, habitIds: ['a'] },
          ];
          // Ghost entry is ~128 h in; start care well past it.
          let t = ts0 + 200 * HOUR;
          for (let d = 0; d < n; d++) {
            t += 24 * HOUR; // one check-in per local day, consecutive
            events.push({
              type: 'CheckIn',
              ts: t,
              habitId: 'a',
              id: `d${d}`,
            });
          }
          // Query just past the midnight ending the last check-in day
          // (for n = 0, just past the 200 h mark).
          const query =
            n > 0
              ? dayStartTs(dayIndex(t, tz) + 1, tz) + 1
              : t + 1;
          const res = stateOrThrow(events, query, tz);
          if (n < 3) {
            expect(res.alive).toBe(false);
            expect(res.streak.currentStreak).toBe(n);
            expect(res.streak.daysToResurrection).toBe(3 - n);
          } else {
            expect(res.alive).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});


