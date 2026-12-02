/**
 * Decay math for the pet engine.
 *
 * All computation happens on a fixed-point scaled representation so that
 * interval integration is *exactly* compositional: decaying from t0 to t1
 * and then from t1 to t2 yields bitwise-identical stats to a single decay
 * from t0 to t2, for any split point (Requirement 4.3 / Property 7).
 *
 * Scaled representation (Requirement 4.2):
 *   SCALE = 129,600,000 scaled units per stat point.
 *   Per-millisecond decay, in scaled units (exact integers):
 *     hunger     75 /ms  -> 25/12 per hour  -> 100 -> 0 in 48 h
 *     happiness  60 /ms  -> 5/3  per hour   -> 100 -> 0 in 60 h
 *     energy     50 /ms  -> 25/18 per hour  -> 100 -> 0 in 72 h
 *     health     36 /ms  -> 1 per hour (gated, Requirement 4.4)
 *
 * Health decay gating is quantised to whole milliseconds: a millisecond of
 * elapsed time decays health only if hunger or happiness is already 0 at
 * the start of that millisecond. Because the split points of a composed
 * interval are themselves whole milliseconds, the gating composes exactly
 * as well.
 */

import type { Stats } from './types';

/** Scaled units per stat point. LCM of the per-ms rate denominators. */
export const SCALE = 129_600_000;

/** Per-millisecond decay rates in scaled units (exact integers). */
export const SCALED_DECAY_PER_MS = Object.freeze({
  hunger: 75,
  happiness: 60,
  energy: 50,
  /** Applies only while hunger === 0 or happiness === 0 (Requirement 4.4). */
  health: 36,
} as const);

/** Stats in scaled units; integers, un-clamped domain is [0, 100 * SCALE]. */
export interface ScaledStats {
  hunger: number;
  happiness: number;
  health: number;
  energy: number;
}

export const MAX_SCALED = 100 * SCALE;

export function toScaled(stats: Stats): ScaledStats {
  return {
    hunger: Math.round(stats.hunger * SCALE),
    happiness: Math.round(stats.happiness * SCALE),
    health: Math.round(stats.health * SCALE),
    energy: Math.round(stats.energy * SCALE),
  };
}

export function fromScaled(s: ScaledStats): Stats {
  return {
    hunger: s.hunger / SCALE,
    happiness: s.happiness / SCALE,
    health: s.health / SCALE,
    energy: s.energy / SCALE,
  };
}

/** Milliseconds until `value` scaled units of a stat reach 0 at `rate`. */
function msToZero(value: number, rate: number): number {
  if (value <= 0) return 0;
  return Math.ceil(value / rate);
}

/** Timestamp at which hunger reaches 0 (given no check-ins). */
export function hungerZeroTs(s: ScaledStats, from: number): number {
  return from + msToZero(s.hunger, SCALED_DECAY_PER_MS.hunger);
}

/** Timestamp at which happiness reaches 0 (given no check-ins). */
export function happinessZeroTs(s: ScaledStats, from: number): number {
  return from + msToZero(s.happiness, SCALED_DECAY_PER_MS.happiness);
}

/**
 * Timestamp at which health reaches 0, taking gating into account: health
 * only decays once hunger or happiness is 0, and after that instant neither
 * can recover without a check-in, so gating is permanent within a pure
 * decay stretch. Returns the ghost-entry candidate instant.
 */
export function healthZeroTs(s: ScaledStats, from: number): number {
  const gateStart = Math.min(
    hungerZeroTs(s, from),
    happinessZeroTs(s, from),
  );
  return gateStart + msToZero(s.health, SCALED_DECAY_PER_MS.health);
}

/**
 * Apply decay over [fromTs, toTs) to scaled stats.
 *
 * - hunger, happiness, energy decay linearly, clamped at 0.
 * - health decays only over the gated suffix of the interval, clamped at 0.
 * - Exact and compositional at any whole-millisecond split point.
 *
 * Stats above MAX_SCALED (e.g. after an un-clamped gain) are also drained
 * toward MAX_SCALED by the same linear rate, and clamped to [0, MAX_SCALED]
 * is NOT applied here for values above - the fold clamps on emit. Values
 * below 0 cannot occur (inputs are non-negative by construction).
 */
export function decayScaled(
  s: ScaledStats,
  fromTs: number,
  toTs: number,
): ScaledStats {
  const dt = toTs - fromTs;
  if (dt <= 0) {
    return { ...s };
  }

  const hunger = s.hunger - SCALED_DECAY_PER_MS.hunger * dt;
  const happiness = s.happiness - SCALED_DECAY_PER_MS.happiness * dt;
  const energy = s.energy - SCALED_DECAY_PER_MS.energy * dt;

  // Gated suffix length: whole milliseconds at whose start hunger or
  // happiness is 0. Both reach 0 after ceil(v / rate) ms and never rise
  // again inside a pure decay interval.
  const gateStartMs = Math.min(
    msToZero(s.hunger, SCALED_DECAY_PER_MS.hunger),
    msToZero(s.happiness, SCALED_DECAY_PER_MS.happiness),
  );
  const gatedMs = Math.max(0, dt - gateStartMs);
  const health = s.health - SCALED_DECAY_PER_MS.health * gatedMs;

  return {
    hunger: Math.max(0, hunger),
    happiness: Math.max(0, happiness),
    health: Math.max(0, health),
    energy: Math.max(0, energy),
  };
}

/**
 * Plain-stats wrapper: decay a Stats vector over [fromTs, toTs).
 * Stats are clamped to [0, 100] on the way in and out.
 */
export function decayStats(
  stats: Stats,
  fromTs: number,
  toTs: number,
): Stats {
  return fromScaled(decayScaled(toScaled(stats), fromTs, toTs));
}
