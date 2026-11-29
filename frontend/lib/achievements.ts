import { formatDayMonthYear } from "@/lib/format-date";
import type { MaterialIconName } from "@/lib/icons";
import type {
  AchievementCode,
  AchievementResponse,
  AchievementSeries,
} from "@/lib/types/api";

export const ACHIEVEMENT_COUNT = 11;

const KNOWN_CODES = new Set<AchievementCode>([
  "ROUTES_1",
  "ROUTES_10",
  "ROUTES_50",
  "DISTANCE_10_KM",
  "DISTANCE_100_KM",
  "DISTANCE_500_KM",
  "FRIENDS_1",
  "FRIENDS_10",
  "FRIENDS_50",
  "CREW",
  "EARLY_MEMBER",
]);

const SERIES_ORDER: AchievementSeries[] = [
  "ROUTES",
  "DISTANCE",
  "FRIENDS",
  "CREW",
  "EARLY_MEMBER",
];

interface SeriesInfo {
  name: string;
  icon: MaterialIconName;
  description: { self: string; other: string };
  caption: (threshold: number | null) => string;
  levelTitle: (threshold: number | null) => string;
  progressText: ((current: number, threshold: number) => string) | null;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const kilometers = (meters: number) => Math.floor(meters / 1000);

export const ACHIEVEMENT_SERIES_INFO: Record<AchievementSeries, SeriesInfo> = {
  ROUTES: {
    name: "Routes",
    icon: "route",
    description: {
      self: "Routes you finish with friends",
      other: "Routes they finish with friends",
    },
    caption: (threshold) => plural(threshold ?? 0, "route", "routes"),
    levelTitle: (threshold) => plural(threshold ?? 0, "route", "routes"),
    progressText: (current, threshold) => `${current} / ${threshold}`,
  },
  DISTANCE: {
    name: "Distance",
    icon: "straighten",
    description: {
      self: "Total length of the routes you finish with friends",
      other: "Total length of the routes they finish with friends",
    },
    caption: (threshold) => `${kilometers(threshold ?? 0)} km`,
    levelTitle: (threshold) => `${kilometers(threshold ?? 0)} km`,
    progressText: (current, threshold) =>
      `${kilometers(current)} / ${kilometers(threshold)} km`,
  },
  FRIENDS: {
    name: "Friends",
    icon: "group",
    description: {
      self: "Friends you've made on Shmap",
      other: "Friends they've made on Shmap",
    },
    caption: (threshold) => plural(threshold ?? 0, "friend", "friends"),
    levelTitle: (threshold) => plural(threshold ?? 0, "friend", "friends"),
    progressText: (current, threshold) => `${current} / ${threshold}`,
  },
  CREW: {
    name: "Crew",
    icon: "groups",
    description: {
      self: "Finish a route with 4 or more people",
      other: "Finished a route with 4 or more people",
    },
    caption: (threshold) => `${threshold ?? 0}+ people`,
    levelTitle: (threshold) => `A route with ${threshold ?? 0}+ people`,
    progressText: (current, threshold) => `${current} / ${threshold} people`,
  },
  EARLY_MEMBER: {
    name: "Early member",
    icon: "workspace-premium",
    description: {
      self: "Joined Shmap before 2027",
      other: "Joined Shmap before 2027",
    },
    caption: () => "Before 2027",
    levelTitle: () => "Joined before 2027",
    progressText: null,
  },
};

export type AchievementState = "earned" | "in-progress" | "locked";

export interface AchievementLevelView {
  code: AchievementCode;
  level: number;
  title: string;
  subtitle: string;
  state: AchievementState;
}

export interface AchievementSeriesView {
  series: AchievementSeries;
  name: string;
  icon: MaterialIconName;
  description: string;
  state: AchievementState;
  caption: string;
  progress: number | null;
  levels: AchievementLevelView[];
}

export interface AchievementsSummary {
  earnedCount: number;
  series: AchievementSeriesView[];
}

export function buildAchievementSeries(
  items: AchievementResponse[],
  isSelf: boolean,
): AchievementsSummary {
  const known = items.filter((item) => KNOWN_CODES.has(item.achievement));
  const earnedCount = known.filter((item) => item.earnedAt !== null).length;

  const series = SERIES_ORDER.flatMap((key) => {
    const levels = known
      .filter((item) => item.series === key)
      .sort((a, b) => a.level - b.level);
    const view = isSelf
      ? buildOwnSeries(key, levels)
      : buildOtherSeries(key, levels);
    return view ? [view] : [];
  });

  return { earnedCount, series };
}

function buildOtherSeries(
  key: AchievementSeries,
  items: AchievementResponse[],
): AchievementSeriesView | null {
  const info = ACHIEVEMENT_SERIES_INFO[key];
  const earned = items.filter((item) => item.earnedAt !== null);
  const highest = earned.at(-1);
  if (!highest) {
    return null;
  }

  return {
    series: key,
    name: info.name,
    icon: info.icon,
    description: info.description.other,
    state: "earned",
    caption: info.caption(highest.threshold),
    progress: null,
    levels: earned.map((item) => earnedLevel(info, item)),
  };
}

function buildOwnSeries(
  key: AchievementSeries,
  items: AchievementResponse[],
): AchievementSeriesView | null {
  const info = ACHIEVEMENT_SERIES_INFO[key];
  if (items.length === 0) {
    return null;
  }

  const earned = items.filter((item) => item.earnedAt !== null);
  const next = items.find((item) => item.earnedAt === null);
  const highest = earned.at(-1);

  const levels = items.map((item): AchievementLevelView => {
    if (item.earnedAt !== null) {
      return earnedLevel(info, item);
    }
    const progress = item === next ? progressOf(info, item) : null;
    return {
      code: item.achievement,
      level: item.level,
      title: info.levelTitle(item.threshold),
      subtitle: progress?.text ?? "Locked",
      state: item === next ? "in-progress" : "locked",
    };
  });

  if (!next) {
    return {
      series: key,
      name: info.name,
      icon: info.icon,
      description: info.description.self,
      state: "earned",
      caption: info.caption(highest?.threshold ?? null),
      progress: null,
      levels,
    };
  }

  const progress = progressOf(info, next);
  return {
    series: key,
    name: info.name,
    icon: info.icon,
    description: info.description.self,
    state: highest ? "in-progress" : "locked",
    caption: progress?.text ?? info.caption(next.threshold),
    progress: progress?.ratio ?? null,
    levels,
  };
}

function earnedLevel(
  info: SeriesInfo,
  item: AchievementResponse,
): AchievementLevelView {
  return {
    code: item.achievement,
    level: item.level,
    title: info.levelTitle(item.threshold),
    subtitle: `Earned on ${formatDayMonthYear(item.earnedAt ?? "")}`,
    state: "earned",
  };
}

function progressOf(info: SeriesInfo, item: AchievementResponse) {
  if (!info.progressText || item.current === null || !item.threshold) {
    return null;
  }
  const current = Math.min(item.current, item.threshold);
  return {
    text: info.progressText(current, item.threshold),
    ratio: current / item.threshold,
  };
}
