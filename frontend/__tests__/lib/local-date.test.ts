import {
  formatLocalDate,
  formatLocalDateWithYear,
  isLocalToday,
  parseLocalDate,
  toLocalDateString,
} from "@/lib/local-date";

import { localMs, localTime } from "./local-time.helpers";

const NOW = localMs(2026, 1, 15, 12, 0);

describe("parseLocalDate", () => {
  it("reads a YYYY-MM-DD date as local midnight", () => {
    const date = parseLocalDate("2026-03-05");

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(2);
    expect(date.getDate()).toBe(5);
    expect([date.getHours(), date.getMinutes(), date.getSeconds()]).toEqual([
      0, 0, 0,
    ]);
  });

  it("reads the last day of a leap-year February", () => {
    expect(parseLocalDate("2028-02-29").getTime()).toBe(
      localTime(2028, 2, 29, 0).getTime(),
    );
  });
});

describe("toLocalDateString", () => {
  it.each([
    [localTime(2026, 3, 5, 0, 0), "2026-03-05"],
    [localTime(2026, 3, 5, 23, 59), "2026-03-05"],
    [localTime(2026, 12, 31, 12), "2026-12-31"],
    [localTime(999, 1, 2, 12), "0999-01-02"],
  ])("formats %s as %j", (date, expected) => {
    expect(toLocalDateString(date)).toBe(expected);
  });

  it("round-trips with parseLocalDate", () => {
    expect(toLocalDateString(parseLocalDate("2026-07-04"))).toBe("2026-07-04");
  });
});

describe("isLocalToday", () => {
  it.each([
    ["2026-01-15", localMs(2026, 1, 15, 0, 0), true],
    ["2026-01-15", localMs(2026, 1, 15, 23, 59), true],
    ["2026-01-14", NOW, false],
    ["2026-01-16", NOW, false],
  ])("returns %s for %s at the given time", (date, now, expected) => {
    expect(isLocalToday(date, now)).toBe(expected);
  });
});

describe("formatLocalDate", () => {
  it.each([
    ["2026-01-08", "8 Jan"],
    ["2026-12-31", "31 Dec"],
    ["2025-12-31", "31 Dec 2025"],
    ["2027-01-01", "1 Jan 2027"],
  ])("formats %s as %j in January 2026", (date, expected) => {
    expect(formatLocalDate(date, NOW)).toBe(expected);
  });
});

describe("formatLocalDateWithYear", () => {
  it.each([
    ["2026-01-08", "8 Jan 2026"],
    ["2025-12-31", "31 Dec 2025"],
  ])("formats %s as %j", (date, expected) => {
    expect(formatLocalDateWithYear(date)).toBe(expected);
  });
});
