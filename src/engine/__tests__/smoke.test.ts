import { describe, expect, it } from 'vitest';
import type { PetEvent, PetState } from '../index';

describe('engine module smoke test', () => {
  it('engine module types import without DOM usage', () => {
    const event: PetEvent = {
      type: 'PetCreated',
      ts: 0,
      habitIds: ['habit-1'],
    };
    const state: PetState = {
      asOf: 0,
      stats: { hunger: 80, happiness: 80, health: 80, energy: 80 },
      alive: true,
      ghostEntryDay: null,
      paused: false,
      activeHabitIds: ['habit-1'],
      streak: { currentStreak: 0, daysToResurrection: 0 },
    };
    expect(event.type).toBe('PetCreated');
    expect(state.stats.hunger).toBe(80);
  });
});
