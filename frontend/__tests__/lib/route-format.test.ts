import {
  MAX_ROUTE_STOPS,
  MIN_STOPS_TO_FINISH,
  TRAVEL_MODE_LABELS,
  VISIBILITY_OPTIONS,
  formatDateRowValue,
  formatDistance,
  formatDoneMeta,
  formatDoneTitle,
  formatDuration,
  formatFeedPeople,
  formatParticipants,
  formatRouteUpdated,
  formatRoutesSummary,
  formatStopCount,
  formatStopPosition,
  formatStopSubtitle,
  formatTotalDistance,
  formatVisibility,
  joinMeta,
} from "@/lib/route-format";
import type { RouteCompletionResponse, RouteVisibility } from "@/lib/types/api";
import {
  FIXED_DATE,
  makePlace,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";

import { localIso, localMs } from "./local-time.helpers";

// Thursday 15 January 2026, 12:00 local time.
const NOW = localMs(2026, 1, 15, 12, 0);

const me = makeUser({
  id: 1,
  firstName: "Jan",
  lastName: "Kowalski",
  username: "jan",
});
const anna = makeUser({
  id: 2,
  firstName: "Anna",
  lastName: "Nowak",
  username: "anna",
});
const piotr = makeUser({
  id: 3,
  firstName: "Piotr",
  lastName: "Zieliński",
  username: "piotr",
});
const ola = makeUser({
  id: 4,
  firstName: "Ola",
  lastName: "Wiśniewska",
  username: "ola",
});
const ewa = makeUser({
  id: 5,
  firstName: "Ewa",
  lastName: "Lis",
  username: "ewa",
});

describe("formatStopPosition", () => {
  it("tells which stop it is and how many there are", () => {
    expect(formatStopPosition(3, 6)).toBe("stop 3 of 6");
  });
});

describe("constants", () => {
  it("limits a route to 10 stops and needs 2 to finish it", () => {
    expect(MAX_ROUTE_STOPS).toBe(10);
    expect(MIN_STOPS_TO_FINISH).toBe(2);
  });

  it("labels both travel modes", () => {
    expect(TRAVEL_MODE_LABELS).toEqual({
      WALKING: "Walking",
      DRIVING: "Driving",
    });
  });

  it("offers the three visibilities from narrowest to widest", () => {
    expect(VISIBILITY_OPTIONS.map((option) => option.value)).toEqual([
      "PARTICIPANTS",
      "FRIENDS",
      "EVERYONE",
    ]);
    expect(VISIBILITY_OPTIONS[1]).toEqual({
      value: "FRIENDS",
      title: "Friends of participants",
      description: "Participants and their friends",
    });
  });
});

describe("formatStopCount", () => {
  it.each([
    [0, "No stops"],
    [1, "1 stop"],
    [2, "2 stops"],
    [10, "10 stops"],
  ])("formats %i as %j", (count, expected) => {
    expect(formatStopCount(count)).toBe(expected);
  });
});

describe("formatDistance", () => {
  it.each([
    [0, "0 m"],
    [4, "0 m"],
    [5, "10 m"],
    [254, "250 m"],
    [994, "990 m"],
    // Rounds to 1000 m, so it switches to kilometres.
    [995, "1.0 km"],
    [1_049, "1.0 km"],
    [1_050, "1.1 km"],
    [2_400, "2.4 km"],
    [12_345, "12.3 km"],
    [99_949, "99.9 km"],
    // Rounds to 100.0 km, so it drops the decimal.
    [99_950, "100 km"],
    [123_456, "124 km"],
    [1_000_000, "1000 km"],
  ])("formats %i m as %j", (meters, expected) => {
    expect(formatDistance(meters)).toBe(expected);
  });
});

describe("formatTotalDistance", () => {
  it("shows zero as kilometres", () => {
    expect(formatTotalDistance(0)).toBe("0 km");
  });

  it.each([
    [740, "740 m"],
    [12_500, "12.5 km"],
  ])("formats %i m like formatDistance: %j", (meters, expected) => {
    expect(formatTotalDistance(meters)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "1 min"],
    [29, "1 min"],
    [89, "1 min"],
    [90, "2 min"],
    [1_800, "30 min"],
    [3_569, "59 min"],
    [3_570, "1 h"],
    [3_600, "1 h"],
    [5_400, "1 h 30 min"],
    [7_200, "2 h"],
    [7_260, "2 h 1 min"],
    [86_400, "24 h"],
  ])("formats %i s as %j", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("joinMeta", () => {
  it("joins the non-empty parts with a middle dot", () => {
    expect(joinMeta("2 stops", false, null, undefined, "", "1.2 km")).toBe(
      "2 stops · 1.2 km",
    );
  });

  it("returns an empty string without parts", () => {
    expect(joinMeta()).toBe("");
    expect(joinMeta(false, null)).toBe("");
  });
});

describe("formatRouteUpdated", () => {
  it.each([
    ["today", localIso(2026, 1, 15, 9, 5), "updated 09:05"],
    ["yesterday", localIso(2026, 1, 14, 9, 5), "updated yesterday"],
    ["two days ago", localIso(2026, 1, 13, 9, 5), "updated Tue"],
    ["last year", localIso(2025, 11, 3, 9, 5), "updated 3 Nov 2025"],
  ])("shows a route updated %s as %j", (_, iso, expected) => {
    expect(formatRouteUpdated(iso, NOW)).toBe(expected);
  });
});

describe("formatStopSubtitle", () => {
  const attraction = makePlace({ osmKey: "tourism", osmValue: "attraction" });

  it("says I added the stop", () => {
    expect(
      formatStopSubtitle(
        makeRouteStop({ addedBy: me, place: attraction }),
        me.id,
      ),
    ).toBe("Added by you · Attraction");
  });

  it("names the friend who added the stop", () => {
    expect(
      formatStopSubtitle(
        makeRouteStop({ addedBy: anna, place: attraction }),
        me.id,
      ),
    ).toBe("Added by Anna · Attraction");
  });

  it("names the person when my id is unknown", () => {
    expect(
      formatStopSubtitle(makeRouteStop({ addedBy: me, place: attraction })),
    ).toBe("Added by Jan · Attraction");
  });

  it("shows only the category when the person who added it is gone", () => {
    expect(
      formatStopSubtitle(
        makeRouteStop({ addedBy: null, place: attraction }),
        me.id,
      ),
    ).toBe("Attraction");
  });

  it.each([
    ["no OSM key", makePlace({ osmKey: null, osmValue: "attraction" })],
    ["no OSM value", makePlace({ osmKey: "tourism", osmValue: null })],
  ])("leaves out the category with %s", (_, place) => {
    expect(
      formatStopSubtitle(makeRouteStop({ addedBy: anna, place }), me.id),
    ).toBe("Added by Anna");
  });

  it("is empty with neither a person nor a category", () => {
    const place = makePlace({ osmKey: null, osmValue: null });
    expect(
      formatStopSubtitle(makeRouteStop({ addedBy: null, place }), me.id),
    ).toBe("");
  });

  it("uses the general category name for an unknown OSM value", () => {
    const place = makePlace({ osmKey: "amenity", osmValue: "something_new" });
    expect(formatStopSubtitle(makeRouteStop({ addedBy: null, place }))).toBe(
      "Amenity",
    );
  });
});

describe("formatDoneTitle", () => {
  it("shows the finish date with the year", () => {
    expect(formatDoneTitle("2026-01-08")).toBe("Done · 8 Jan 2026");
  });
});

describe("formatDoneMeta", () => {
  it.each([
    ["2026-01-08", "Done 8 Jan"],
    ["2025-12-20", "Done 20 Dec 2025"],
  ])("shows %s as %j in January 2026", (finishedOn, expected) => {
    expect(formatDoneMeta(finishedOn, NOW)).toBe(expected);
  });
});

describe("formatDateRowValue", () => {
  it("marks today's date", () => {
    expect(formatDateRowValue("2026-01-15", NOW)).toBe("Today · 15 Jan 2026");
  });

  it.each([
    ["2026-01-14", "14 Jan 2026"],
    ["2026-01-16", "16 Jan 2026"],
    ["2025-01-15", "15 Jan 2025"],
  ])("shows %s without a mark", (finishedOn, expected) => {
    expect(formatDateRowValue(finishedOn, NOW)).toBe(expected);
  });
});

describe("formatParticipants", () => {
  it.each([
    ["nobody", [], ""],
    ["only me", [me], "You"],
    ["one friend", [anna], "Anna"],
    ["a friend and me", [me, anna], "Anna and you"],
    ["two friends", [anna, piotr], "Anna and Piotr"],
    ["two friends and me", [anna, me, piotr], "Anna, Piotr and you"],
    ["three friends", [anna, piotr, ola], "Anna, Piotr and Ola"],
    [
      "three friends and me",
      [anna, piotr, me, ola],
      "Anna, Piotr and 2 others",
    ],
    ["four friends", [anna, piotr, ola, ewa], "Anna, Piotr and 2 others"],
    [
      "four friends and me",
      [anna, piotr, ola, ewa, me],
      "Anna, Piotr and 3 others",
    ],
  ])("lists %s", (_, participants, expected) => {
    expect(formatParticipants(participants, me.id)).toBe(expected);
  });

  it("does not say You while my id is unknown", () => {
    expect(formatParticipants([me, anna])).toBe("Jan and Anna");
  });
});

describe("formatVisibility", () => {
  function completion(
    visibility: RouteVisibility,
    effectiveVisibility: RouteVisibility,
  ): RouteCompletionResponse {
    return {
      finishedOn: "2026-01-14",
      completedAt: FIXED_DATE,
      visibility,
      effectiveVisibility,
      participants: [],
    };
  }

  it("explains when a private participant limits Everyone to friends", () => {
    expect(formatVisibility(completion("EVERYONE", "FRIENDS"))).toEqual({
      line: "Visible to everyone, limited to friends",
      note: "A participant's account is private",
    });
  });

  it.each([
    ["PARTICIPANTS", "PARTICIPANTS", "Visible to participants only"],
    ["FRIENDS", "FRIENDS", "Visible to friends of participants"],
    ["EVERYONE", "EVERYONE", "Visible to everyone"],
    // Only the Everyone → Friends limit gets the explanation.
    ["EVERYONE", "PARTICIPANTS", "Visible to participants only"],
  ] as const)(
    "describes %s limited to %s as %j",
    (visibility, effective, line) => {
      expect(formatVisibility(completion(visibility, effective))).toEqual({
        line,
        note: null,
      });
    },
  );
});

describe("formatRoutesSummary", () => {
  it.each([
    [0, 0, ""],
    [2, 0, "2 planned"],
    [0, 1, "1 done"],
    [2, 3, "2 planned · 3 done"],
  ])("summarizes %i planned and %i done as %j", (planned, done, expected) => {
    expect(formatRoutesSummary(planned, done)).toBe(expected);
  });
});

describe("formatFeedPeople", () => {
  it("is empty without participants", () => {
    expect(formatFeedPeople([], me.id)).toEqual({ author: "", withLine: null });
  });

  it("names the first participant as the author", () => {
    expect(formatFeedPeople([anna], me.id)).toEqual({
      author: "Anna Nowak",
      withLine: null,
    });
  });

  it("uses the author's username when they have no name", () => {
    const nameless = makeUser({
      username: "ghost",
      firstName: "",
      lastName: " ",
    });
    expect(formatFeedPeople([nameless]).author).toBe("@ghost");
  });

  it.each([
    ["one other person", [anna, piotr], "with Piotr"],
    ["me", [anna, me], "with you"],
    ["two others", [anna, piotr, me], "with Piotr and you"],
    ["three others", [anna, piotr, ola, ewa], "with Piotr and 2 others"],
    ["four others", [anna, me, piotr, ola, ewa], "with you and 3 others"],
  ])("adds a with line for %s", (_, participants, expected) => {
    expect(formatFeedPeople(participants, me.id)).toEqual({
      author: "Anna Nowak",
      withLine: expected,
    });
  });

  it("names me by first name while my id is unknown", () => {
    expect(formatFeedPeople([anna, me]).withLine).toBe("with Jan");
  });
});
