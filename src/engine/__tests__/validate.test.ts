// Property tests for the event-log validator.
// Feature: pet-engine, Properties 6, 19, 15 (Requirements 3.2, 3.6, 10.2,
// 10.3, 10.5, 10.7, 8.4, 9.4, 9.5).

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isEngineError } from '../errors';
import type { EngineError } from '../errors';
import type { PetEvent } from '../types';
import { validateEventLog } from '../validate';
import {
  EXPECTED_REASON,
  arbMalformedLog,
  arbTzOffset,
  arbTs,
  arbValidLog,
  arbValidLogGhost,
} from './generators';

function expectError(
  res: PetEvent[] | EngineError,
): EngineError {
  if (!isEngineError(res)) {
    throw new Error(`expected EngineError, got state: ${JSON.stringify(res)}`);
  }
  return res;
}

describe('generator / validator sync', () => {
  it('every arbValidLog output passes validation', () => {
    fc.assert(
      fc.property(arbValidLog, (b) => {
        const res = validateEventLog(b.log, b.queryTime, b.tzOffsetMinutes);
        expect(isEngineError(res)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('every arbValidLogGhost output passes validation', () => {
    fc.assert(
      fc.property(arbValidLogGhost, (b) => {
        const res = validateEventLog(b.log, b.queryTime, b.tzOffsetMinutes);
        expect(isEngineError(res)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 6: check-in validation (Requirements 3.2, 3.6, 10.7)', () => {
  it('rejects a duplicate active check-in for the same habit on the same day', () => {
    fc.assert(
      fc.property(arbTzOffset, arbTs, (tz, ts) => {
        const log: PetEvent[] = [
          { type: 'PetCreated', ts, habitIds: ['a', 'b'] },
          { type: 'CheckIn', ts: ts + 1, habitId: 'a', id: 'c1' },
          { type: 'CheckIn', ts: ts + 2, habitId: 'a', id: 'c2' },
        ];
        const err = expectError(
          validateEventLog(log, ts + 3_600_000, tz),
        );
        expect(err.kind).toBe('validation');
        if (err.kind === 'validation') {
          expect(err.reason).toBe('duplicate active check-in for habit on day');
          expect(err.eventIndex).toBe(2);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('accepts a re-check-in after the active one is reversed (Requirement 3.2/3.4)', () => {
    fc.assert(
      fc.property(arbTzOffset, arbTs, (tz, ts) => {
        const log: PetEvent[] = [
          { type: 'PetCreated', ts, habitIds: ['a'] },
          { type: 'CheckIn', ts: ts + 1, habitId: 'a', id: 'c1' },
          { type: 'Reversal', ts: ts + 2, reversesCheckInId: 'c1' },
          { type: 'CheckIn', ts: ts + 3, habitId: 'a', id: 'c2' },
        ];
        const res = validateEventLog(log, ts + 3_600_000, tz);
        expect(isEngineError(res)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects a check-in for a habit not in the active set', () => {
    fc.assert(
      fc.property(arbTzOffset, arbTs, (tz, ts) => {
        const log: PetEvent[] = [
          { type: 'PetCreated', ts, habitIds: ['a'] },
          { type: 'CheckIn', ts: ts + 1, habitId: 'z', id: 'c1' },
        ];
        const err = expectError(validateEventLog(log, ts + 3_600_000, tz));
        expect(err.kind).toBe('validation');
        if (err.kind === 'validation') {
          expect(err.reason).toBe('habit not active at check-in time');
          expect(err.eventIndex).toBe(1);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('rejects pre-PetCreated events', () => {
    fc.assert(
      fc.property(arbTzOffset, arbTs, (tz, ts) => {
        const log: PetEvent[] = [
          { type: 'Pause', ts: ts - 1 },
          { type: 'PetCreated', ts, habitIds: ['a'] },
        ];
        const err = expectError(validateEventLog(log, ts + 3_600_000, tz));
        expect(err).toEqual({
          kind: 'invalid-log',
          reason: 'log must begin with PetCreated',
        });
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 19: malformed log rejection (Requirements 8.4, 9.4)', () => {
  it('every corruption yields a descriptive EngineError, never events', () => {
    fc.assert(
      fc.property(arbMalformedLog, (m) => {
        const res = validateEventLog(
          m.log,
          m.queryTime,
          m.tzOffsetMinutes,
        );
        const err = expectError(res);
        if (m.corruption === 'prepend') {
          expect(err).toEqual({
            kind: 'invalid-log',
            reason: 'log must begin with PetCreated',
          });
        } else {
          expect(err.kind).toBe('validation');
          if (err.kind === 'validation') {
            expect(err.reason).toBe(EXPECTED_REASON[m.corruption]);
            expect(err.eventIndex).toBeGreaterThanOrEqual(0);
            expect(err.eventIndex).toBeLessThan(m.log.length);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 15: habit set size invariant (Requirements 10.2, 10.3, 10.5, 9.5)', () => {
  it('rejects HabitAdded beyond MAX_HABITS and HabitRemoved below MIN_HABITS', () => {
    fc.assert(
      fc.property(arbTzOffset, arbTs, (tz, ts) => {
        const full: PetEvent[] = [
          { type: 'PetCreated', ts, habitIds: ['a', 'b', 'c'] },
          { type: 'HabitAdded', ts: ts + 1, habitId: 'd' },
        ];
        const errFull = expectError(
          validateEventLog(full, ts + 3_600_000, tz),
        );
        expect(errFull.kind).toBe('validation');
        if (errFull.kind === 'validation') {
          expect(errFull.reason).toBe('habit set exceeds MAX_HABITS');
          expect(errFull.eventIndex).toBe(1);
        }

        const single: PetEvent[] = [
          { type: 'PetCreated', ts, habitIds: ['a'] },
          { type: 'HabitRemoved', ts: ts + 1, habitId: 'a' },
        ];
        const errSingle = expectError(
          validateEventLog(single, ts + 3_600_000, tz),
        );
        expect(errSingle.kind).toBe('validation');
        if (errSingle.kind === 'validation') {
          expect(errSingle.reason).toBe('habit set below MIN_HABITS');
          expect(errSingle.eventIndex).toBe(1);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('the active habit set stays within [1, 3] at every step of a valid log', () => {
    fc.assert(
      fc.property(arbValidLog, (b) => {
        const first = b.log[0]!;
        if (first.type !== 'PetCreated') throw new Error('bad log');
        const active = new Set<string>(first.habitIds);
        expect(active.size).toBeGreaterThanOrEqual(1);
        expect(active.size).toBeLessThanOrEqual(3);
        for (const ev of b.log.slice(1)) {
          if (ev.type === 'HabitAdded') active.add(ev.habitId);
          else if (ev.type === 'HabitRemoved') active.delete(ev.habitId);
          expect(active.size).toBeGreaterThanOrEqual(1);
          expect(active.size).toBeLessThanOrEqual(3);
        }
      }),
      { numRuns: 100 },
    );
  });
});
