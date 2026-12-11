import type {
  AchievementLevelView,
  AchievementSeriesView,
} from "@/lib/achievements";

/** A view-model level row, as built by lib/achievements. */
export function makeLevel(
  overrides: Partial<AchievementLevelView> = {},
): AchievementLevelView {
  return {
    code: "ROUTES_1",
    level: 1,
    title: "1 route",
    subtitle: "Earned on 15 Jan 2026",
    state: "earned",
    ...overrides,
  };
}

/** A view-model series column, as built by lib/achievements. */
export function makeSeries(
  overrides: Partial<AchievementSeriesView> = {},
): AchievementSeriesView {
  return {
    series: "ROUTES",
    name: "Routes",
    icon: "route",
    description: "Routes you finish with friends",
    state: "in-progress",
    caption: "4 / 10",
    progress: 0.4,
    levels: [
      makeLevel(),
      makeLevel({
        code: "ROUTES_10",
        level: 2,
        title: "10 routes",
        subtitle: "4 / 10",
        state: "in-progress",
      }),
      makeLevel({
        code: "ROUTES_50",
        level: 3,
        title: "50 routes",
        subtitle: "Locked",
        state: "locked",
      }),
    ],
    ...overrides,
  };
}
