import { formatDayMonthYear, formatMonthYear } from "@/lib/format-date";

import { localIso } from "./local-time.helpers";

// Both helpers format an instant in the device's time zone, so the inputs are local times.

describe("formatMonthYear", () => {
  it.each([
    [localIso(2026, 1, 15), "January 2026"],
    [localIso(2025, 12, 31, 23, 59), "December 2025"],
    [localIso(2026, 2, 1, 0, 0), "February 2026"],
  ])("formats %s as %j", (iso, expected) => {
    expect(formatMonthYear(iso)).toBe(expected);
  });
});

describe("formatDayMonthYear", () => {
  it.each([
    [localIso(2026, 1, 15), "15 Jan 2026"],
    [localIso(2025, 12, 31, 23, 59), "31 Dec 2025"],
    [localIso(2026, 3, 1, 0, 0), "1 Mar 2026"],
  ])("formats %s as %j", (iso, expected) => {
    expect(formatDayMonthYear(iso)).toBe(expected);
  });
});
