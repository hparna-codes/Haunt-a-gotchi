/**
 * Public constants for the pet engine.
 * Shared constants for the pet engine. Types come from types.ts.
 *
 * Requirements: 4.2 (decay rates), 7.6 (resurrection baseline),
 * 10.1 (hatch stats), 11.1 (check-in gains).
 */

import type { Stats } from './types';

/** Stats at hatch: all 80. Requirement 10.1 / Property 16. */
export const HATCH_STATS: Readonly<Stats> = Object.freeze({
  hunger: 80,
  happiness: 80,
  health: 80,
  energy: 80,
});

/** Stats applied at resurrection. Requirement 7.6. */
export const RESURRECTION_BASELINE: Readonly<Stats> = Object.freeze({
  hunger: 60,
  happiness: 60,
  health: 60,
  energy: 60,
});

/**
 * Check-in gains, applied while alive, clamped at 100.
 * Requirement 11.1 / Property 17.
 */
export const CHECK_IN_HUNGER_GAIN = 25;
export const CHECK_IN_HAPPINESS_GAIN = 15;
export const CHECK_IN_HEALTH_GAIN = 10;
export const CHECK_IN_ENERGY_GAIN = 10;

/** Convenience bundle mirroring the individual gains. */
export const CHECK_IN_GAINS: Readonly<Stats> = Object.freeze({
  hunger: CHECK_IN_HUNGER_GAIN,
  happiness: CHECK_IN_HAPPINESS_GAIN,
  health: CHECK_IN_HEALTH_GAIN,
  energy: CHECK_IN_ENERGY_GAIN,
});

/**
 * Decay rates per hour while alive and unpaused (Requirement 4.2).
 * Chosen so a fully-fed pet cannot ghost before 72 h:
 *   hunger 25/12/h  -> 100 -> 0 in 48 h
 *   happiness 5/3/h -> 100 -> 0 in 60 h
 *   energy 25/18/h  -> 100 -> 0 in 72 h
 */
export const DECAY_RATES_PER_HOUR: Readonly<{
  hunger: number;
  happiness: number;
  energy: number;
}> = Object.freeze({
  hunger: 25 / 12,
  happiness: 5 / 3,
  energy: 25 / 18,
});

/**
 * Health decay per hour, gated: applies only while hunger === 0
 * or happiness === 0 (Requirement 4.4).
 */
export const HEALTH_DECAY_PER_HOUR = 1;

/** Active habit set size bounds (Requirements 10.2, 10.3). */
export const MAX_HABITS = 3;
export const MIN_HABITS = 1;
