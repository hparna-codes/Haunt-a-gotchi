/**
 * Event-log validator (Requirements 8.4, 3.2, 3.6, 10.5, 10.7, 1.6).
 *
 * Two passes, then query-time truncation:
 *
 * 1. Structural (full log): known event type, numeric finite `ts`,
 *    chronological (non-decreasing) order.
 * 2. PetCreated must be the first surviving event after truncation.
 * 3. Semantic (truncated portion): habit set size stays within
 *    [MIN_HABITS, MAX_HABITS], check-ins only for active habits, at most
 *    one active check-in per (habit, local day), reversals reference known
 *    check-ins.
 *
 * Redundant reversals and pause/resume mismatches are idempotent no-ops,
 * never errors (Requirements 3.4, 5.5, 5.6). All failures are returned as
 * `EngineError` values; `eventIndex` refers to the (untruncated) input log.
 */

import { dayIndex } from './calendar';
import { MAX_HABITS, MIN_HABITS } from './constants';
import type { EngineError } from './errors';
import type { CheckInId, PetEvent } from './types';

const KNOWN_TYPES = new Set([
  'PetCreated',
  'HabitAdded',
  'HabitRemoved',
  'CheckIn',
  'Reversal',
  'Pause',
  'Resume',
]);

function validationError(
  eventIndex: number,
  reason: string,
): EngineError {
  return { kind: 'validation', eventIndex, reason };
}

/**
 * Validate and normalize an event log.
 *
 * Returns the events with `ts <= queryTime` (original order preserved)
 * or a descriptive `EngineError`. Never throws for bad input.
 */
export function validateEventLog(
  events: PetEvent[],
  queryTime: number,
  tzOffsetMinutes: number,
): PetEvent[] | EngineError {
  if (!Array.isArray(events) || events.length === 0) {
    return { kind: 'invalid-log', reason: 'log must begin with PetCreated' };
  }

  // ---- Structural pass (whole log, future events included) ----
  let prevTs: number | null = null;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i] as { type?: unknown; ts?: unknown };
    if (
      typeof ev !== 'object' ||
      ev === null ||
      typeof ev.type !== 'string' ||
      !KNOWN_TYPES.has(ev.type)
    ) {
      return validationError(i, 'unknown event type');
    }
    if (typeof ev.ts !== 'number' || !Number.isFinite(ev.ts)) {
      return validationError(i, 'missing or non-numeric ts');
    }
    if (prevTs !== null && ev.ts < prevTs) {
      return validationError(i, 'event out of chronological order');
    }
    prevTs = ev.ts;
  }

  // ---- Query-time truncation (Requirement 1.6) ----
  const truncated: { ev: PetEvent; index: number }[] = [];
  for (let i = 0; i < events.length; i++) {
    if ((events[i] as PetEvent).ts <= queryTime) {
      truncated.push({ ev: events[i] as PetEvent, index: i });
    }
  }
  if (truncated.length === 0 || truncated[0]!.ev.type !== 'PetCreated') {
    return { kind: 'invalid-log', reason: 'log must begin with PetCreated' };
  }

  const created = truncated[0]!.ev;
  if (typeof created !== 'object' || created.type !== 'PetCreated') {
    return { kind: 'invalid-log', reason: 'log must begin with PetCreated' };
  }
  const habitIds = created.habitIds;
  if (
    !Array.isArray(habitIds) ||
    habitIds.length < MIN_HABITS ||
    habitIds.length > MAX_HABITS ||
    new Set(habitIds).size !== habitIds.length
  ) {
    return {
      kind: 'invalid-log',
      reason: 'PetCreated must carry between 1 and 3 distinct habit ids',
    };
  }

  // ---- Semantic pass (truncated portion, original indices) ----
  const active = new Set<string>(habitIds);
  // `${habitId}|${day}` -> the id of the active (not reversed) check-in.
  const activeCheckIn = new Map<string, CheckInId>();
  // check-in id -> { habitId, day, reversed }
  const checkIns = new Map<
    CheckInId,
    { habitId: string; day: number; reversed: boolean }
  >();

  for (let j = 1; j < truncated.length; j++) {
    const { ev, index } = truncated[j]!;
    switch (ev.type) {
      case 'PetCreated': {
        return validationError(index, 'duplicate PetCreated event');
      }
      case 'HabitAdded': {
        if (active.has(ev.habitId)) {
          return validationError(index, 'habit already active');
        }
        if (active.size >= MAX_HABITS) {
          return validationError(index, 'habit set exceeds MAX_HABITS');
        }
        active.add(ev.habitId);
        break;
      }
      case 'HabitRemoved': {
        if (!active.has(ev.habitId)) {
          return validationError(index, 'habit not active at removal time');
        }
        if (active.size <= MIN_HABITS) {
          return validationError(index, 'habit set below MIN_HABITS');
        }
        active.delete(ev.habitId);
        break;
      }
      case 'CheckIn': {
        if (!active.has(ev.habitId)) {
          return validationError(
            index,
            'habit not active at check-in time',
          );
        }
        if (checkIns.has(ev.id)) {
          return validationError(index, 'duplicate check-in id');
        }
        const day = dayIndex(ev.ts, tzOffsetMinutes);
        const key = `${ev.habitId}|${day}`;
        if (activeCheckIn.has(key)) {
          return validationError(
            index,
            'duplicate active check-in for habit on day',
          );
        }
        activeCheckIn.set(key, ev.id);
        checkIns.set(ev.id, { habitId: ev.habitId, day, reversed: false });
        break;
      }
      case 'Reversal': {
        const ci = checkIns.get(ev.reversesCheckInId);
        if (!ci) {
          return validationError(
            index,
            'reversal references unknown check-in',
          );
        }
        if (ci.reversed) {
          break; // redundant reversal: idempotent no-op
        }
        ci.reversed = true;
        activeCheckIn.delete(`${ci.habitId}|${ci.day}`);
        break;
      }
      case 'Pause':
      case 'Resume':
        // Idempotence is the fold's concern; no constraint here.
        break;
    }
  }

  return truncated.map(({ ev }) => ev);
}
