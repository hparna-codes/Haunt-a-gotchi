/**
 * Error union for the pet engine.
 *
 * The engine never throws for bad input: every failure is returned as an
 * `EngineError` value (Requirement 8.4). The union is discriminated on
 * `kind` so callers can narrow with a switch or equality check.
 */

/**
 * A validation failure tied to a specific event in the log.
 *
 * `eventIndex` is the 0-based index of the offending event in the
 * (untruncated) input log; `reason` is a human-readable description.
 */
export interface ValidationEngineError {
  kind: 'validation';
  /** 0-based index of the offending event in the input log. */
  eventIndex: number;
  /** Human-readable description of the failure. */
  reason: string;
}

/**
 * A log-level failure not attributable to a single event, e.g. the log does
 * not begin with a PetCreated event.
 */
export interface InvalidLogEngineError {
  kind: 'invalid-log';
  /** Human-readable description of the failure. */
  reason: string;
}

/** All engine failures. Discriminated on `kind`. */
export type EngineError = ValidationEngineError | InvalidLogEngineError;

/** Type guard narrowing an unknown value to `EngineError`. */
export function isEngineError(value: unknown): value is EngineError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return kind === 'validation' || kind === 'invalid-log';
}
