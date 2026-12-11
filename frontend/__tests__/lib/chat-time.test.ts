import {
  calendarDaysAgo,
  formatChatListTime,
  formatDayLabel,
  formatMessageTime,
  isSameDay,
} from "@/lib/chat-time";

import { localIso, localMs } from "./local-time.helpers";

// Thursday 15 January 2026, 12:00 local time.
const NOW = localMs(2026, 1, 15, 12, 0);

describe("calendarDaysAgo", () => {
  it.each([
    ["earlier the same day", localMs(2026, 1, 15, 0, 1), 0],
    ["later the same day", localMs(2026, 1, 15, 23, 59), 0],
    ["one minute before midnight", localMs(2026, 1, 14, 23, 59), 1],
    ["the day before at the same time", localMs(2026, 1, 14, 12, 0), 1],
    ["a week before", localMs(2026, 1, 8, 18, 0), 7],
    ["the day after", localMs(2026, 1, 16, 8, 0), -1],
    ["the previous year", localMs(2025, 12, 31, 12, 0), 15],
  ])("counts %s as %i", (_, time, expected) => {
    expect(calendarDaysAgo(time, NOW)).toBe(expected);
  });

  it("counts whole calendar days across a daylight saving change", () => {
    // Europe and the US switch clocks in late March / early November; in zones
    // without DST these are plain days.
    expect(
      calendarDaysAgo(localMs(2026, 3, 28, 12), localMs(2026, 3, 30, 12)),
    ).toBe(2);
    expect(
      calendarDaysAgo(localMs(2026, 10, 24, 12), localMs(2026, 11, 2, 12)),
    ).toBe(9);
  });
});

describe("formatChatListTime", () => {
  it.each([
    ["today", localIso(2026, 1, 15, 9, 5), "09:05"],
    ["just after midnight today", localIso(2026, 1, 15, 0, 7), "00:07"],
    ["in the future (clock skew)", localIso(2026, 1, 16, 21, 30), "21:30"],
    ["yesterday", localIso(2026, 1, 14, 23, 59), "Yesterday"],
    ["two days ago", localIso(2026, 1, 13, 10, 0), "Tue"],
    ["six days ago", localIso(2026, 1, 9, 10, 0), "Fri"],
    ["seven days ago", localIso(2026, 1, 8, 10, 0), "8 Jan"],
    ["earlier this year", localIso(2026, 1, 1, 10, 0), "1 Jan"],
    ["last year", localIso(2025, 12, 20, 10, 0), "20 Dec 2025"],
  ])("shows a message from %s as %j", (_, iso, expected) => {
    expect(formatChatListTime(iso, NOW)).toBe(expected);
  });

  it("shows a weekday for a recent day of the previous year", () => {
    expect(
      formatChatListTime(localIso(2025, 12, 31, 10), localMs(2026, 1, 2, 9)),
    ).toBe("Wed");
  });
});

describe("formatMessageTime", () => {
  it.each([
    [localIso(2026, 1, 15, 9, 5), "09:05"],
    [localIso(2026, 1, 15, 0, 0), "00:00"],
    [localIso(2026, 1, 15, 23, 59), "23:59"],
  ])("formats %s as a 24-hour time", (iso, expected) => {
    expect(formatMessageTime(iso)).toBe(expected);
  });
});

describe("isSameDay", () => {
  it("is true for two times on the same local day", () => {
    expect(
      isSameDay(localIso(2026, 1, 15, 0, 0), localIso(2026, 1, 15, 23, 59)),
    ).toBe(true);
  });

  it("is false across local midnight", () => {
    expect(
      isSameDay(localIso(2026, 1, 14, 23, 59), localIso(2026, 1, 15, 0, 0)),
    ).toBe(false);
  });

  it("is false for the same day of another month", () => {
    expect(
      isSameDay(localIso(2026, 2, 15, 12), localIso(2026, 1, 15, 12)),
    ).toBe(false);
  });
});

describe("formatDayLabel", () => {
  it.each([
    ["today", localIso(2026, 1, 15, 0, 1), "Today"],
    ["in the future (clock skew)", localIso(2026, 1, 17, 8, 0), "Today"],
    ["yesterday", localIso(2026, 1, 14, 8, 0), "Yesterday"],
    ["two days ago", localIso(2026, 1, 13, 8, 0), "Tue"],
    ["six days ago", localIso(2026, 1, 9, 8, 0), "Fri"],
    ["seven days ago", localIso(2026, 1, 8, 8, 0), "8 Jan"],
    ["last year", localIso(2025, 12, 1, 8, 0), "1 Dec 2025"],
  ])("labels a day from %s as %j", (_, iso, expected) => {
    expect(formatDayLabel(iso, NOW)).toBe(expected);
  });
});
