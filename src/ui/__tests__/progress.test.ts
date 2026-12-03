import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  dailyChallenge,
  discoveryRarity,
  levelInfo,
  perfectDaysThisWeek,
  speciesOf,
  stageOf,
  totalXp,
  weekOf,
  xpForLevel,
} from '../progress';
import { CATALOG, coinBalance, discoveryFor, shopToday } from '../shop';
import { emptyPlay, emptySave, normalizeSave, type Memory } from '../store';

const mem = (over: Partial<Memory> = {}): Memory => ({
  daysTogether: 0,
  totalCheckIns: 0,
  perHabit: {},
  favoriteHabitId: null,
  fullDays: 0,
  missedYesterday: [],
  consistency: 0,
  personality: 'curious',
  ghosted: 0,
  resurrected: 0,
  today: 20000,
  dayHabits: {},
  fullDayList: [],
  ...over,
});

describe('levels', () => {
  it('level is monotonic in XP and progress stays within [0, 1)', () => {
    fc.assert(
      fc.property(fc.nat(100_000), fc.nat(100_000), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const L = levelInfo(lo);
        expect(levelInfo(hi).level).toBeGreaterThanOrEqual(L.level);
        expect(L.pct).toBeGreaterThanOrEqual(0);
        expect(L.pct).toBeLessThan(1);
        expect(lo).toBeGreaterThanOrEqual(xpForLevel(L.level));
      }),
    );
  });
  it('evolution stages happen at levels 3 and 6', () => {
    expect([1, 2, 3, 5, 6, 9].map(stageOf)).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('XP comes from history: undoing a check-in (fewer check-ins) never increases XP', () => {
    fc.assert(
      fc.property(fc.nat(500), fc.nat(50), fc.nat(1000), (n, full, bonus) => {
        const play = { ...emptyPlay(), bonusXp: bonus };
        expect(totalXp(mem({ totalCheckIns: n + 1, fullDays: full }), play)).toBeGreaterThan(totalXp(mem({ totalCheckIns: n, fullDays: full }), play));
      }),
    );
  });
});

describe('evolution species', () => {
  it('follows the dominant habit category, otherwise balanced', () => {
    expect(speciesOf(mem({ perHabit: { code: 8, walk: 2 } }))).toBe('circuit');
    expect(speciesOf(mem({ perHabit: { study: 3, read: 3, walk: 2 } }))).toBe('scholar');
    expect(speciesOf(mem({ perHabit: { code: 3, walk: 3, water: 3 } }))).toBe('aurora');
    expect(speciesOf(mem())).toBe('aurora');
  });
});

describe('daily content is deterministic (no re-rolls)', () => {
  it('same pet + day always gives the same discovery, rarity and shop', () => {
    fc.assert(
      fc.property(fc.nat(2_000_000_000), fc.integer({ min: 19000, max: 22000 }), (seed, day) => {
        expect(discoveryRarity(seed, day)).toBe(discoveryRarity(seed, day));
        expect(discoveryFor(seed, day, []).item?.id).toBe(discoveryFor(seed, day, []).item?.id);
        expect(shopToday(day).map((i) => i.id)).toEqual(shopToday(day).map((i) => i.id));
        expect(new Set(shopToday(day).map((i) => i.id)).size).toBe(3);
      }),
    );
  });
  it('a discovery never hands out an item you already own', () => {
    fc.assert(
      fc.property(fc.nat(2_000_000_000), fc.integer({ min: 19000, max: 22000 }), fc.subarray(CATALOG.map((i) => i.id)), (seed, day, owned) => {
        const d = discoveryFor(seed, day, owned);
        if (d.item) expect(owned).not.toContain(d.item.id);
        else expect(d.coins).toBeGreaterThan(0);
      }),
    );
  });
  it('daily challenge is the same all day and goals are reachable', () => {
    const habits = [{ id: 'walk', label: 'Walk', emoji: '' }];
    const a = dailyChallenge(20001, habits, mem(), [], null);
    expect(dailyChallenge(20001, habits, mem(), [], null).id).toBe(a.id);
    expect(a.goal).toBeGreaterThan(0);
    expect(a.goal).toBeLessThanOrEqual(4);
  });
});

describe('weeks', () => {
  it('weeks run Monday to Sunday', () => {
    // 1970-01-05 (day 4) was a Monday.
    expect(weekOf(4)).toBe(weekOf(10));
    expect(weekOf(3)).not.toBe(weekOf(4));
    expect(perfectDaysThisWeek(mem({ fullDayList: [4, 5, 11] }), 6)).toBe(2);
  });
});

describe('saves', () => {
  it('repairs garbage into a valid save', () => {
    for (const junk of [null, 42, 'x', { pet: { name: 1 } }, { shop: 'nope', play: null }]) {
      const s = normalizeSave(junk);
      expect(s.shop.equip.scene).toBe('garden');
      expect(Array.isArray(s.graveyard)).toBe(true);
      expect(s.play.reminders.time).toBe('17:00');
    }
  });
  it('migrates v1 single-accessory saves', () => {
    const s = normalizeSave({ shop: { owned: ['scarf', 'beach'], accessory: 'scarf', scene: 'beach', spent: 50 } });
    expect(s.shop.equip.costume).toBe('scarf');
    expect(s.shop.equip.scene).toBe('beach');
    expect(s.shop.owned).toContain('garden');
    expect(s.shop.spent).toBe(50);
  });
  it('coin balance never goes negative', () => {
    const s = { ...emptySave(), shop: { ...emptySave().shop, spent: 9999 } };
    expect(coinBalance(s, mem({ totalCheckIns: 2 }))).toBe(0);
  });
});
