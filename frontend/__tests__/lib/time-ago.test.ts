import { formatFeedTime, formatTimeAgo } from "@/lib/time-ago";

import { localIso, localMs } from "./local-time.helpers";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Thursday 15 January 2026, 12:00 local time.
const NOW = localMs(2026, 1, 15, 12, 0);

function ago(ms: number) {
  return new Date(NOW - ms).toISOString();
}

describe("formatTimeAgo", () => {
  it.each([
    ["0 s", 0, "now"],
    ["a time in the future", -5 * MINUTE, "now"],
    ["59.999 s", MINUTE - 1, "now"],
    ["1 min", MINUTE, "1m"],
    ["59 min 59 s", HOUR - SECOND, "59m"],
    ["1 h", HOUR, "1h"],
    ["23 h 59 min", DAY - MINUTE, "23h"],
    ["1 day", DAY, "1d"],
    ["6 days 23 h", 7 * DAY - HOUR, "6d"],
    ["7 days", 7 * DAY, "1w"],
    ["20 days", 20 * DAY, "2w"],
    ["364 days", 364 * DAY, "52w"],
    ["365 days", 365 * DAY, "1y"],
    ["800 days", 800 * DAY, "2y"],
  ])("shows %s ago as %j", (_, elapsed, expected) => {
    expect(formatTimeAgo(ago(elapsed), NOW)).toBe(expected);
  });
});

describe("formatFeedTime", () => {
  it.each([
    ["a time in the future", ago(-10 * MINUTE), "just now"],
    ["30 s ago", ago(30 * SECOND), "just now"],
    ["1 min ago", ago(MINUTE), "1m ago"],
    ["45 min ago", ago(45 * MINUTE), "45m ago"],
    ["1 h ago", ago(HOUR), "1h ago"],
    [
      "late yesterday, less than a day ago",
      localIso(2026, 1, 14, 23, 0),
      "13h ago",
    ],
    ["23 h 59 min ago", ago(DAY - MINUTE), "23h ago"],
    ["24 h ago", ago(DAY), "yesterday"],
    ["early yesterday", localIso(2026, 1, 14, 0, 5), "yesterday"],
    [
      "two calendar days ago, less than 48 h",
      localIso(2026, 1, 13, 23, 0),
      "2 days ago",
    ],
    ["six days ago", localIso(2026, 1, 9, 8, 0), "6 days ago"],
    ["seven days ago", localIso(2026, 1, 8, 8, 0), "8 Jan"],
    ["last year", localIso(2025, 12, 20, 8, 0), "20 Dec 2025"],
  ])("shows %s as %j", (_, iso, expected) => {
    expect(formatFeedTime(iso, NOW)).toBe(expected);
  });
});
