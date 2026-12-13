import { Dimensions } from "react-native";
import { act, screen, userEvent } from "@testing-library/react-native";

import { AchievementsCard } from "@/components/profile/achievements-card";
import type { AchievementsSummary } from "@/lib/achievements";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "../ui/ui.helpers";
import { makeSeries } from "./achievements.helpers";

const SUMMARY: AchievementsSummary = {
  earnedCount: 3,
  series: [
    makeSeries(),
    makeSeries({
      series: "EARLY_MEMBER",
      name: "Early member",
      icon: "workspace-premium",
      description: "Joined Shmap before 2027",
      state: "locked",
      caption: "Before 2027",
      progress: null,
      levels: [],
    }),
  ],
};

const header = () =>
  screen.getByRole("button", { name: "3 of 11 achievements" });

describe("AchievementsCard", () => {
  it("renders nothing without any series", async () => {
    await renderWithProviders(
      <AchievementsCard summary={{ earnedCount: 0, series: [] }} />,
    );

    expect(screen.toJSON()).toBeNull();
  });

  it("starts collapsed with the earned count and one chip per series", async () => {
    await renderWithProviders(
      <AchievementsCard summary={SUMMARY} className="mx-6" />,
    );

    expect(header()).toBeCollapsed();
    expect(header()).toHaveTextContent(
      `3 / 11achievements${materialGlyph("route")}${materialGlyph("workspace-premium")}${materialGlyph("expand-more")}`,
    );
    expect(
      screen.queryByRole("button", { name: /^Routes,/ }),
    ).not.toBeOnTheScreen();
  });

  it("expands into one column per series and collapses again", async () => {
    await renderWithProviders(<AchievementsCard summary={SUMMARY} />);
    const user = userEvent.setup();

    await user.press(header());

    expect(header()).toBeExpanded();
    expect(header()).toHaveTextContent(
      `3 / 11achievements${materialGlyph("expand-less")}`,
    );
    expect(
      screen.getByRole("button", { name: "Routes, 4 of 10" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Early member, Before 2027" }),
    ).toBeOnTheScreen();

    await user.press(header());

    expect(header()).toBeCollapsed();
    expect(
      screen.queryByRole("button", { name: "Routes, 4 of 10" }),
    ).not.toBeOnTheScreen();
  });

  it("opens the levels of a series from its column and closes them", async () => {
    await renderWithProviders(<AchievementsCard summary={SUMMARY} />);
    const user = userEvent.setup();
    await user.press(header());

    await user.press(
      screen.getByRole("button", { name: "Early member, Before 2027" }),
    );

    expect(screen.getByText("Joined Shmap before 2027")).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Close" }));

    expect(
      screen.queryByText("Joined Shmap before 2027"),
    ).not.toBeOnTheScreen();
  });

  describe("on a narrow screen", () => {
    const original = Dimensions.get("window");

    afterEach(async () => {
      await act(() => Dimensions.set({ window: original, screen: original }));
    });

    it("still shows every chip in the collapsed header", async () => {
      const narrow = { ...original, width: 360 };
      await act(() => Dimensions.set({ window: narrow, screen: narrow }));
      await renderWithProviders(<AchievementsCard summary={SUMMARY} />);

      expect(screen.getByText(materialGlyph("route"))).toBeOnTheScreen();
      expect(
        screen.getByText(materialGlyph("workspace-premium")),
      ).toBeOnTheScreen();
    });
  });
});
