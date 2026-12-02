// Property tests for decay math.
// Feature: pet-engine, Property 8: Health decay gating — health never
// decreases over an interval in which hunger > 0 and happiness > 0
// throughout (Requirement 4.4). Also covers exact interval decomposition
// (Requirement 4.3) at the decay-function level.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  SCALE,
  SCALED_DECAY_PER_MS,
  decayScaled,
  toScaled,
} from '../decay';
import type { ScaledStats } from '../decay';

const arbStats = fc.record({
  hunger: fc.double({ min: 1, max: 100, noNaN: true }),
  happiness: fc.double({ min: 1, max: 100, noNaN: true }),
  health: fc.double({ min: 0, max: 100, noNaN: true }),
  energy: fc.double({ min: 0, max: 100, noNaN: true }),
});

/** An (stats, dt) pair where hunger and happiness stay > 0 for the whole dt. */
const arbPositiveInterval = arbStats.chain((stats) => {
  const s = toScaled(stats);
  // Largest dt (ms) keeping both strictly positive, minus 1 ms of safety.
  const maxDt =
    Math.floor(
      Math.min(
        s.hunger / SCALED_DECAY_PER_MS.hunger,
        s.happiness / SCALED_DECAY_PER_MS.happiness,
      ),
    ) - 1;
  return fc
    .record({
      t0: fc.integer({ min: 0, max: 1_000_000 }),
      dt: fc.integer({ min: 0, max: Math.max(0, maxDt) }),
    })
    .map(({ t0, dt }) => ({ s, t0, dt }));
});

describe('Property 8: health decay gating (Requirement 4.4)', () => {
  it('health never decreases while hunger > 0 and happiness > 0 throughout', () => {
    fc.assert(
      fc.property(arbPositiveInterval, ({ s, t0, dt }) => {
        const out = decayScaled(s, t0, t0 + dt);
        // Both feed stats stayed strictly positive...
        expect(out.hunger).toBeGreaterThan(0);
        expect(out.happiness).toBeGreaterThan(0);
        // ...so health is untouched, and nothing left [0, 100].
        expect(out.health).toBe(s.health);
        for (const v of Object.values(out)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100 * SCALE);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('decay composition (Requirement 4.3, decay level)', () => {
  it('t0->t1 then t1->t2 equals t0->t2 for any split, gated or not', () => {
    const arbStatsAny = fc.record({
      hunger: fc.double({ min: 0, max: 100, noNaN: true }),
      happiness: fc.double({ min: 0, max: 100, noNaN: true }),
      health: fc.double({ min: 0, max: 100, noNaN: true }),
      energy: fc.double({ min: 0, max: 100, noNaN: true }),
    });
    const arbCase = fc.record({
      stats: arbStatsAny,
      t0: fc.integer({ min: 0, max: 1_000_000 }),
      dt1: fc.integer({ min: 0, max: 5 * 86_400_000 }),
      dt2: fc.integer({ min: 0, max: 5 * 86_400_000 }),
    });
    fc.assert(
      fc.property(arbCase, ({ stats, t0, dt1, dt2 }) => {
        const s = toScaled(stats);
        const t1 = t0 + dt1;
        const t2 = t1 + dt2;
        const oneShot = decayScaled(s, t0, t2);
        const split = decayScaled(decayScaled(s, t0, t1), t1, t2);
        expect(split).toEqual(oneShot);
      }),
      { numRuns: 100 },
    );
  });
});

describe('gated health decay actually fires (Requirement 4.4)', () => {
  it('decays exactly 1 stat point per hour while hunger is 0', () => {
    const s: ScaledStats = {
      ...toScaled({ hunger: 0, happiness: 80, health: 50, energy: 80 }),
    };
    const out = decayScaled(s, 0, 3_600_000);
    expect(out.health / SCALE).toBeCloseTo(49, 10);
    // Hunger stays clamped at 0; others decay at their own rates.
    expect(out.hunger).toBe(0);
  });

  it('decays while happiness is 0 as well (OR gating)', () => {
    const s: ScaledStats = {
      ...toScaled({ hunger: 80, happiness: 0, health: 50, energy: 80 }),
    };
    const out = decayScaled(s, 0, 3_600_000);
    expect(out.health / SCALE).toBeCloseTo(49, 10);
  });

  it('gating begins mid-interval exactly when hunger crosses 0', () => {
    // Hunger 1 point = 1 * SCALE units; hits 0 after ceil(SCALE/75) ms.
    const s: ScaledStats = {
      ...toScaled({ hunger: 1, happiness: 80, health: 50, energy: 80 }),
    };
    const crossMs = Math.ceil(s.hunger / SCALED_DECAY_PER_MS.hunger);
    // 1 ms before the crossing: no gating, health intact.
    expect(decayScaled(s, 0, crossMs - 1).health).toBe(s.health);
    // 1 ms after the crossing: exactly 1 gated millisecond elapsed.
    const gated = decayScaled(s, 0, crossMs + 1);
    expect(s.health - gated.health).toBe(SCALED_DECAY_PER_MS.health);
  });
});

