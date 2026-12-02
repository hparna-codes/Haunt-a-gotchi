// Feature: pet-engine, constants
// Unit tests for the public constants exported from the engine's public API.
import { describe, expect, it } from 'vitest';
import {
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
} from '../index';

describe('public constants', () => {
  it('HATCH_STATS is all 80 (Requirement 10.1)', () => {
    expect(HATCH_STATS).toEqual({ hunger: 80, happiness: 80, health: 80, energy: 80 });
  });

  it('RESURRECTION_BASELINE is all 60 (Requirement 7.6)', () => {
    expect(RESURRECTION_BASELINE).toEqual({ hunger: 60, happiness: 60, health: 60, energy: 60 });
  });

  it('check-in gains match the specified deltas (Requirement 11.1)', () => {
    expect(CHECK_IN_HUNGER_GAIN).toBe(25);
    expect(CHECK_IN_HAPPINESS_GAIN).toBe(15);
    expect(CHECK_IN_HEALTH_GAIN).toBe(10);
    expect(CHECK_IN_ENERGY_GAIN).toBe(10);
    expect(CHECK_IN_GAINS).toEqual({
      hunger: 25,
      happiness: 15,
      health: 10,
      energy: 10,
    });
  });

  it('decay rates match the 72h-guarantee schedule (Requirement 4.2)', () => {
    expect(DECAY_RATES_PER_HOUR.hunger).toBeCloseTo(25 / 12, 10);
    expect(DECAY_RATES_PER_HOUR.happiness).toBeCloseTo(5 / 3, 10);
    expect(DECAY_RATES_PER_HOUR.energy).toBeCloseTo(25 / 18, 10);
    expect(HEALTH_DECAY_PER_HOUR).toBe(1);
    // 100 stat units drained at the per-hour rate equals the documented drain time
    expect(100 / (DECAY_RATES_PER_HOUR.hunger as number)).toBeCloseTo(48, 10);
    expect(100 / (DECAY_RATES_PER_HOUR.happiness as number)).toBeCloseTo(60, 10);
    expect(100 / (DECAY_RATES_PER_HOUR.energy as number)).toBeCloseTo(72, 10);
  });

  it('habit set bounds are 1..3 (Requirements 10.2, 10.3)', () => {
    expect(MIN_HABITS).toBe(1);
    expect(MAX_HABITS).toBe(3);
    expect(MIN_HABITS).toBeLessThan(MAX_HABITS);
  });
});
