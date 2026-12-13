import {
  ACHIEVEMENT_COUNT,
  ACHIEVEMENT_SERIES_INFO,
  buildAchievementSeries,
} from "@/lib/achievements";
import type {
  AchievementCode,
  AchievementResponse,
  AchievementSeries,
} from "@/lib/types/api";
import { makeAchievement } from "@/test/fixtures";

import { localIso } from "./local-time.helpers";

// A local time, so "Earned on" shows 15 Jan 2026 in every time zone.
const EARNED_AT = localIso(2026, 1, 15, 12, 0);
const EARNED_ON = "Earned on 15 Jan 2026";

function item(
  achievement: AchievementCode,
  series: AchievementSeries,
  level: number,
  threshold: number | null,
  earned: boolean,
  current: number | null = null,
): AchievementResponse {
  return makeAchievement({
    achievement,
    series,
    level,
    threshold,
    earnedAt: earned ? EARNED_AT : null,
    current,
  });
}

const routes = (
  earned: [boolean, boolean, boolean],
  current: number | null,
) => [
  item("ROUTES_1", "ROUTES", 1, 1, earned[0], current),
  item("ROUTES_10", "ROUTES", 2, 10, earned[1], current),
  item("ROUTES_50", "ROUTES", 3, 50, earned[2], current),
];

/** The whole catalog as the API returns it for my own profile. */
function catalog(earned: boolean) {
  return [
    ...routes([earned, earned, earned], 0),
    item("DISTANCE_10_KM", "DISTANCE", 1, 10_000, earned, 0),
    item("DISTANCE_100_KM", "DISTANCE", 2, 100_000, earned, 0),
    item("DISTANCE_500_KM", "DISTANCE", 3, 500_000, earned, 0),
    item("FRIENDS_1", "FRIENDS", 1, 1, earned, 0),
    item("FRIENDS_10", "FRIENDS", 2, 10, earned, 0),
    item("FRIENDS_50", "FRIENDS", 3, 50, earned, 0),
    item("CREW", "CREW", 1, 4, earned, 0),
    item("EARLY_MEMBER", "EARLY_MEMBER", 1, null, earned, null),
  ];
}

describe("ACHIEVEMENT_SERIES_INFO", () => {
  it.each([
    ["ROUTES", 1, "1 route", "1 route"],
    ["ROUTES", 10, "10 routes", "10 routes"],
    ["ROUTES", null, "0 routes", "0 routes"],
    ["DISTANCE", 10_000, "10 km", "10 km"],
    ["DISTANCE", 100_999, "100 km", "100 km"],
    ["DISTANCE", null, "0 km", "0 km"],
    ["FRIENDS", 1, "1 friend", "1 friend"],
    ["FRIENDS", 50, "50 friends", "50 friends"],
    ["FRIENDS", null, "0 friends", "0 friends"],
    ["CREW", 4, "4+ people", "A route with 4+ people"],
    ["CREW", null, "0+ people", "A route with 0+ people"],
    ["EARLY_MEMBER", null, "Before 2027", "Joined before 2027"],
  ] as const)(
    "%s with threshold %s: caption %j, level %j",
    (series, threshold, caption, title) => {
      const info = ACHIEVEMENT_SERIES_INFO[series];
      expect(info.caption(threshold)).toBe(caption);
      expect(info.levelTitle(threshold)).toBe(title);
    },
  );

  it.each([
    ["ROUTES", 4, 10, "4 / 10"],
    ["DISTANCE", 9_999, 10_000, "9 / 10 km"],
    ["FRIENDS", 3, 10, "3 / 10"],
    ["CREW", 2, 4, "2 / 4 people"],
  ] as const)(
    "%s shows progress %i of %i as %j",
    (series, current, threshold, text) => {
      expect(
        ACHIEVEMENT_SERIES_INFO[series].progressText?.(current, threshold),
      ).toBe(text);
    },
  );

  it("shows no progress for Early member", () => {
    expect(ACHIEVEMENT_SERIES_INFO.EARLY_MEMBER.progressText).toBeNull();
  });

  it("describes each series for my profile and for others", () => {
    expect(ACHIEVEMENT_SERIES_INFO.ROUTES.description).toEqual({
      self: "Routes you finish with friends",
      other: "Routes they finish with friends",
    });
    expect(ACHIEVEMENT_SERIES_INFO.CREW.description.other).toBe(
      "Finished a route with 4 or more people",
    );
  });
});

describe("buildAchievementSeries", () => {
  it("has 11 achievements in the catalog", () => {
    expect(ACHIEVEMENT_COUNT).toBe(11);
    expect(buildAchievementSeries(catalog(true), true).earnedCount).toBe(
      ACHIEVEMENT_COUNT,
    );
  });

  it("returns nothing for an empty list", () => {
    expect(buildAchievementSeries([], true)).toEqual({
      earnedCount: 0,
      series: [],
    });
    expect(buildAchievementSeries([], false)).toEqual({
      earnedCount: 0,
      series: [],
    });
  });

  it("orders the series and ignores codes the app does not know", () => {
    const unknown = makeAchievement({
      achievement: "MARATHON" as AchievementCode,
      series: "ROUTES",
      earnedAt: EARNED_AT,
    });
    const { earnedCount, series } = buildAchievementSeries(
      [...catalog(true).reverse(), unknown],
      true,
    );

    expect(earnedCount).toBe(11);
    expect(series.map((view) => view.series)).toEqual([
      "ROUTES",
      "DISTANCE",
      "FRIENDS",
      "CREW",
      "EARLY_MEMBER",
    ]);
    expect(series[0].levels.map((level) => level.code)).toEqual([
      "ROUTES_1",
      "ROUTES_10",
      "ROUTES_50",
    ]);
  });

  describe("my own profile", () => {
    it("shows a fully earned series with the highest level as caption", () => {
      const [view] = buildAchievementSeries(
        routes([true, true, true], 60),
        true,
      ).series;

      expect(view).toEqual({
        series: "ROUTES",
        name: "Routes",
        icon: "route",
        description: "Routes you finish with friends",
        state: "earned",
        caption: "50 routes",
        progress: null,
        levels: [
          {
            code: "ROUTES_1",
            level: 1,
            title: "1 route",
            subtitle: EARNED_ON,
            state: "earned",
          },
          {
            code: "ROUTES_10",
            level: 2,
            title: "10 routes",
            subtitle: EARNED_ON,
            state: "earned",
          },
          {
            code: "ROUTES_50",
            level: 3,
            title: "50 routes",
            subtitle: EARNED_ON,
            state: "earned",
          },
        ],
      });
    });

    it("shows progress towards the next level of a started series", () => {
      const [view] = buildAchievementSeries(
        routes([true, false, false], 4),
        true,
      ).series;

      expect(view).toMatchObject({
        state: "in-progress",
        caption: "4 / 10",
        progress: 0.4,
        levels: [
          { code: "ROUTES_1", state: "earned", subtitle: EARNED_ON },
          {
            code: "ROUTES_10",
            state: "in-progress",
            title: "10 routes",
            subtitle: "4 / 10",
          },
          {
            code: "ROUTES_50",
            state: "locked",
            title: "50 routes",
            subtitle: "Locked",
          },
        ],
      });
    });

    it("shows a series without earned levels as locked with progress to the first", () => {
      const [view] = buildAchievementSeries(
        routes([false, false, false], 0),
        true,
      ).series;

      expect(view).toMatchObject({
        state: "locked",
        caption: "0 / 1",
        progress: 0,
        levels: [
          { state: "in-progress", subtitle: "0 / 1" },
          { state: "locked", subtitle: "Locked" },
          { state: "locked", subtitle: "Locked" },
        ],
      });
    });

    it("caps the progress at the threshold", () => {
      const [view] = buildAchievementSeries(
        routes([true, false, false], 15),
        true,
      ).series;

      expect(view).toMatchObject({ caption: "10 / 10", progress: 1 });
      expect(view.levels[1].subtitle).toBe("10 / 10");
    });

    it("shows distance progress in whole kilometres", () => {
      const [view] = buildAchievementSeries(
        [
          item("DISTANCE_10_KM", "DISTANCE", 1, 10_000, true, 37_800),
          item("DISTANCE_100_KM", "DISTANCE", 2, 100_000, false, 37_800),
          item("DISTANCE_500_KM", "DISTANCE", 3, 500_000, false, 37_800),
        ],
        true,
      ).series;

      expect(view).toMatchObject({
        name: "Distance",
        icon: "straighten",
        caption: "37 / 100 km",
        progress: 0.378,
      });
      expect(view.levels.map((level) => level.title)).toEqual([
        "10 km",
        "100 km",
        "500 km",
      ]);
    });

    it("falls back to the next level's caption without a current value", () => {
      const [view] = buildAchievementSeries(
        routes([true, false, false], null),
        true,
      ).series;

      expect(view).toMatchObject({
        state: "in-progress",
        caption: "10 routes",
        progress: null,
      });
      expect(view.levels[1]).toMatchObject({
        state: "in-progress",
        subtitle: "Locked",
      });
    });

    it("does not divide by a zero threshold", () => {
      const [view] = buildAchievementSeries(
        [item("CREW", "CREW", 1, 0, false, 3)],
        true,
      ).series;

      expect(view).toMatchObject({ caption: "0+ people", progress: null });
    });

    it("shows Early member as earned once it is earned", () => {
      const [view] = buildAchievementSeries(
        [item("EARLY_MEMBER", "EARLY_MEMBER", 1, null, true)],
        true,
      ).series;

      expect(view).toEqual({
        series: "EARLY_MEMBER",
        name: "Early member",
        icon: "workspace-premium",
        description: "Joined Shmap before 2027",
        state: "earned",
        caption: "Before 2027",
        progress: null,
        levels: [
          {
            code: "EARLY_MEMBER",
            level: 1,
            title: "Joined before 2027",
            subtitle: EARNED_ON,
            state: "earned",
          },
        ],
      });
    });

    it("shows an unearned Early member as locked without progress", () => {
      const [view] = buildAchievementSeries(
        [item("EARLY_MEMBER", "EARLY_MEMBER", 1, null, false)],
        true,
      ).series;

      expect(view).toMatchObject({
        state: "locked",
        caption: "Before 2027",
        progress: null,
        levels: [
          {
            title: "Joined before 2027",
            subtitle: "Locked",
            state: "in-progress",
          },
        ],
      });
    });

    it("counts only earned known achievements", () => {
      expect(
        buildAchievementSeries(
          [
            ...routes([true, true, false], 12),
            item("CREW", "CREW", 1, 4, false, 2),
          ],
          true,
        ).earnedCount,
      ).toBe(2);
    });
  });

  describe("another person's profile", () => {
    it("shows only earned levels with the highest as caption", () => {
      const { earnedCount, series } = buildAchievementSeries(
        [
          item("FRIENDS_10", "FRIENDS", 2, 10, true),
          item("FRIENDS_1", "FRIENDS", 1, 1, true),
          item("FRIENDS_50", "FRIENDS", 3, 50, false),
        ],
        false,
      );

      expect(earnedCount).toBe(2);
      expect(series).toEqual([
        {
          series: "FRIENDS",
          name: "Friends",
          icon: "group",
          description: "Friends they've made on Shmap",
          state: "earned",
          caption: "10 friends",
          progress: null,
          levels: [
            {
              code: "FRIENDS_1",
              level: 1,
              title: "1 friend",
              subtitle: EARNED_ON,
              state: "earned",
            },
            {
              code: "FRIENDS_10",
              level: 2,
              title: "10 friends",
              subtitle: EARNED_ON,
              state: "earned",
            },
          ],
        },
      ]);
    });

    it("leaves out series without earned levels", () => {
      const { series } = buildAchievementSeries(
        [
          ...routes([false, false, false], null),
          item("CREW", "CREW", 1, 4, true),
        ],
        false,
      );

      expect(series.map((view) => view.series)).toEqual(["CREW"]);
      expect(series[0]).toMatchObject({
        description: "Finished a route with 4 or more people",
        caption: "4+ people",
      });
    });
  });
});
