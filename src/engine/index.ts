/**
 * Public API surface of the pet engine.
 *
 * `computePetState` is a pure function of (event log, query timestamp,
 * timezone offset): it validates, folds, and emits a clamped `PetState`
 * snapshot, or returns an `EngineError` - it never throws for bad input.
 * There are no side effects, no wall-clock reads, and no mutable stat
 * storage (Requirements 1.1, 1.6, 2.3, 2.4, 8.3).
 */

import { emitPetState, runFold } from './fold';
import { isEngineError } from './errors';
import type { EngineError } from './errors';
import { validateEventLog } from './validate';
import type { PetEvent, PetState } from './types';

export type {
  PetEvent,
  Stats,
  PetState,
  DayStreakInfo,
  HabitId,
  CheckInId,
  EventLog,
} from './types';

export type {
  EngineError,
  ValidationEngineError,
  InvalidLogEngineError,
} from './errors';
export { isEngineError } from './errors';

export {
  HATCH_STATS,
  RESURRECTION_BASELINE,
  CHECK_IN_HUNGER_GAIN,
  CHECK_IN_HAPPINESS_GAIN,
  CHECK_IN_HEALTH_GAIN,
  CHECK_IN_ENERGY_GAIN,
  CHECK_IN_GAINS,
  DECAY_RATES_PER_HOUR,
  HEALTH_DECAY_PER_HOUR,
  MAX_HABITS,
  MIN_HABITS,
} from './constants';

export { validateEventLog } from './validate';

/**
 * Compute the full pet state at `queryTime` (UTC ms) for `log`, with local
 * days derived from `tzOffsetMinutes` (minutes east of UTC, e.g. 330 for
 * UTC+05:30). Pure and deterministic (Requirement 1.1).
 */
export function computePetState(
  log: PetEvent[],
  queryTime: number,
  tzOffsetMinutes: number,
): PetState | EngineError {
  const validated = validateEventLog(log, queryTime, tzOffsetMinutes);
  if (isEngineError(validated)) {
    return validated;
  }
  const state = runFold(validated, queryTime, tzOffsetMinutes);
  return emitPetState(state, queryTime);
}
