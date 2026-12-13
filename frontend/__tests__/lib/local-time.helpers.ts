/**
 * Local wall-clock times for date tests. The date helpers in lib/ format and compare in
 * the device's time zone, so tests build their inputs from local times instead of UTC
 * strings. That way they pass in any TZ the test machine uses.
 */

/** A local date and time; `month` is 1-based. */
export function localTime(
  year: number,
  month: number,
  day: number,
  hours = 12,
  minutes = 0,
): Date {
  return new Date(year, month - 1, day, hours, minutes);
}

/** The same local time as an ISO instant, as the API sends timestamps. */
export function localIso(...args: Parameters<typeof localTime>): string {
  return localTime(...args).toISOString();
}

/** The same local time as epoch milliseconds, as the app passes `now`. */
export function localMs(...args: Parameters<typeof localTime>): number {
  return localTime(...args).getTime();
}
