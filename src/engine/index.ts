// Public API surface of the pet engine. Implementation lands in later tasks.

export type {
  PetEvent,
  Stats,
  PetState,
  DayStreakInfo,
  HabitId,
  CheckInId,
  EventLog,
} from './types';

// Errors (task 2.2) — canonical definitions live in ./errors.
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
