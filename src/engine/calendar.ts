/**
 * Day calendar for the pet engine.
 *
 * Days are derived purely from the explicit timezone offset with integer
 * arithmetic - no `Date` timezone machinery, no wall clock (Requirement 1.7).
 *
 * dayIndex(ts, tzOffsetMinutes) = floor((ts + tzOffsetMinutes * 60_000) / 86_400_000)
 *
 * `tzOffsetMinutes` sign is "minutes east of UTC" (e.g. 330 for UTC+05:30),
 * the negation of `Date#getTimezoneOffset`.
 */

/** Milliseconds in one calendar day. */
export const MS_PER_DAY = 86_400_000;

/** Local day index of a UTC-millisecond timestamp. */
export function dayIndex(ts: number, tzOffsetMinutes: number): number {
  const offsetMs = tzOffsetMinutes * 60_000;
  // Math.floor handles negative pre-epoch values correctly.
  return Math.floor((ts + offsetMs) / MS_PER_DAY);
}

/** UTC-millisecond timestamp of local midnight that starts the given day. */
export function dayStartTs(day: number, tzOffsetMinutes: number): number {
  const offsetMs = tzOffsetMinutes * 60_000;
  return day * MS_PER_DAY - offsetMs;
}

/** UTC-millisecond timestamp of local midnight that ends the given day. */
export function dayEndTs(day: number, tzOffsetMinutes: number): number {
  return dayStartTs(day + 1, tzOffsetMinutes);
}

/**
 * All local-midnight timestamps (UTC ms, strictly increasing) that fall in
 * the half-open interval (fromTs, toTs].
 *
 * Used by the fold to walk day boundaries between two fold positions.
 * `fromTs` itself is excluded so consecutive calls compose without
 * duplicating boundaries.
 */
export function localMidnightsBetween(
  fromTs: number,
  toTs: number,
  tzOffsetMinutes: number,
): number[] {
  const midnights: number[] = [];
  if (toTs <= fromTs) return midnights;
  // First midnight strictly after fromTs: day after the one containing fromTs
  // (unless fromTs is exactly on a boundary, which dayIndex already places
  // in the following day, so dayStart of that index is > fromTs).
  const fromDay = dayIndex(fromTs, tzOffsetMinutes);
  let day = fromDay;
  let t = dayStartTs(day, tzOffsetMinutes);
  if (t <= fromTs) {
    day += 1;
    t = dayStartTs(day, tzOffsetMinutes);
  }
  while (t <= toTs) {
    midnights.push(t);
    day += 1;
    t = dayStartTs(day, tzOffsetMinutes);
  }
  return midnights;
}

/**
 * Whether two timestamps fall on the same local day.
 */
export function sameLocalDay(
  tsA: number,
  tsB: number,
  tzOffsetMinutes: number,
): boolean {
  return dayIndex(tsA, tzOffsetMinutes) === dayIndex(tsB, tzOffsetMinutes);
}
