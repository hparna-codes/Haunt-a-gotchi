import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CRATE_POOL, CRATES, rollItem, rollRarity } from '../Crates';
import { GAMES, type Input } from '../minigames';

describe('crates', () => {
  it('every crate’s odds add up to 100%', () => {
    for (const c of CRATES) expect(Object.values(c.odds).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('only rolls rarities the crate lists, and only items from the crate pool', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CRATES), fc.double({ min: 0, max: 0.999999, noNaN: true }), fc.double({ min: 0, max: 0.999999, noNaN: true }), (crate, r1, r2) => {
        expect(crate.odds[rollRarity(crate, r1)]).toBeGreaterThan(0);
        const item = rollItem(crate, r1, r2);
        expect(CRATE_POOL).toContain(item);
      }),
    );
  });
});

describe('mini-games', () => {
  const idle: Input = { left: false, right: false, leftPressed: false, rightPressed: false, actionPressed: false };
  it('coins per round are capped at 30 and never negative', () => {
    fc.assert(
      fc.property(fc.constantFrom(...GAMES), fc.nat(100_000), (g, score) => {
        const c = g.coins(score);
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(30);
      }),
    );
  });
  it('action games end if you never move, and scores never go negative', () => {
    for (const g of GAMES.filter((x) => x.id !== 'timing')) {
      const s = g.create();
      for (let i = 0; i < 60 * 120 && !s.over; i++) g.step(s, 1 / 60, idle);
      expect(s.over).toBe(true);
      expect(s.score).toBeGreaterThanOrEqual(0);
    }
  });
  it('a game that is over no longer changes', () => {
    for (const g of GAMES) {
      const s = g.create();
      s.over = true;
      const before = JSON.stringify(s);
      g.step(s, 0.5, { ...idle, left: true, actionPressed: true, leftPressed: true });
      expect(JSON.stringify(s)).toBe(before);
    }
  });
});
