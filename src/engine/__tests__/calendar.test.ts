// Unit tests for the day calendar (Requirement 1.7).
import { describe, expect, it } from 'vitest';
import {
  MS_PER_DAY,
  dayEndTs,
  dayIndex,
  dayStartTs,
  localMidnightsBetween,
  sameLocalDay,
} from '../calendar';

const EPOCH_DAY_20454 = 20454; // 2026-01-01T00:00:00Z
const T0 = EPOCH_DAY_20454 * MS_PER_DAY; // exact local (UTC+0) midnight

describe('dayIndex', () => {
  it('is exact at a UTC midnight', () => {
    expect(dayIndex(T0, 0)).toBe(20454);
  });

  it('shifts by exactly +1 for a +1440-minute offset, -1 for -1440', () => {
    for (const tz of [-720, 0, 330, 840]) {
      const base = dayIndex(T0 + 12 * 3_600_000, tz);
      expect(dayIndex(T0 + 12 * 3_600_000, tz + 1440)).toBe(base + 1);
      expect(dayIndex(T0 + 12 * 3_600_000, tz - 1440)).toBe(base - 1);
    }
  });

  it('attributes a 23:30-local timestamp to its day, and crosses the boundary when the offset shifts +30', () => {
    const t2330 = T0 + MS_PER_DAY - 30 * 60_000; // 23:30 local (UTC+0)
    expect(dayIndex(t2330, 0)).toBe(20454);
    expect(dayIndex(t2330, 30)).toBe(20455); // 24:00 -> next day
  });

  it('is pure in (ts, offset) and monotone non-decreasing in ts', () => {
    const a = dayIndex(T0 + 1, 330);
    const b = dayIndex(T0 + 1, 330);
    expect(a).toBe(b);
    expect(dayIndex(T0 + 1, 330)).toBeLessThanOrEqual(dayIndex(T0 + 2, 330));
  });
});

describe('day boundaries', () => {
  it('dayStartTs is the inverse of dayIndex, offset by the shift', () => {
    for (const tz of [-720, 0, 330, 840]) {
      const t = T0 + 3_600_000;
      const d = dayIndex(t, tz);
      expect(dayStartTs(d, tz)).toBeLessThanOrEqual(t);
      expect(t).toBeLessThan(dayEndTs(d, tz));
      expect(dayIndex(dayStartTs(d, tz), tz)).toBe(d);
      expect(dayEndTs(d, tz)).toBe(dayStartTs(d + 1, tz));
    }
  });
});

describe('localMidnightsBetween', () => {
  it('enumerates the local midnights in (from, to] for UTC+05:30', () => {
    const tz = 330;
    const offsetMs = tz * 60_000;
    const from = T0;
    const to = T0 + 3 * MS_PER_DAY;
    // Local midnights are at k * MS_PER_DAY - offsetMs.
    const expected: number[] = [];
    for (let k = 20455; k <= 20457; k++) {
      const m = k * MS_PER_DAY - offsetMs;
      if (m > from && m <= to) expected.push(m);
    }
    expect(localMidnightsBetween(from, to, tz)).toEqual(expected);
  });

  it('is empty when to <= from, and excludes fromTs itself', () => {
    expect(localMidnightsBetween(T0, T0, 0)).toEqual([]);
    expect(localMidnightsBetween(T0 + 1, T0, 0)).toEqual([]);
    // T0 is exactly a UTC+0 midnight: it must not be re-enumerated.
    expect(localMidnightsBetween(T0, T0 + 1, 0)).toEqual([]);
    // ...but the next midnight is included.
    expect(localMidnightsBetween(T0, T0 + MS_PER_DAY, 0)).toEqual([T0 + MS_PER_DAY]);
  });

  it('composes: (a,b] ++ (b,c] equals (a,c]', () => {
    const tz = 330;
    const a = T0 + 5 * MS_PER_DAY;
    const b = a + 2 * MS_PER_DAY + 3 * 3_600_000;
    const c = b + 4 * MS_PER_DAY + 11 * 3_600_000;
    const split = [...localMidnightsBetween(a, b, tz), ...localMidnightsBetween(b, c, tz)];
    expect(split).toEqual(localMidnightsBetween(a, c, tz));
  });
});

describe('sameLocalDay', () => {
  it('matches dayIndex equality', () => {
    const x = T0 + 23 * 3_600_000;
    const y = T0 + 23.5 * 3_600_000; // 23:30, same local day as 23:00
    expect(sameLocalDay(x, y, 0)).toBe(dayIndex(x, 0) === dayIndex(y, 0));
    expect(sameLocalDay(x, y, 0)).toBe(true);
    expect(sameLocalDay(x, y + 3 * 3_600_000, 0)).toBe(false);
  });
});

