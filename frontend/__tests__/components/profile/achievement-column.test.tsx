import type { TestInstance } from "test-renderer";
import { screen, userEvent } from "@testing-library/react-native";

import { AchievementColumn } from "@/components/profile/achievement-column";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "../ui/ui.helpers";
import { makeSeries } from "./achievements.helpers";

function progressFill(column: TestInstance) {
  return column.queryAll(
    (node) =>
      typeof node.props.style?.width === "string" &&
      node.props.style.width.endsWith("%"),
  );
}

describe("AchievementColumn", () => {
  it("shows the series icon, name and caption, read as 'x of y'", async () => {
    await renderWithProviders(
      <AchievementColumn series={makeSeries()} onPress={jest.fn()} />,
    );

    const column = screen.getByRole("button", { name: "Routes, 4 of 10" });
    expect(column).toHaveTextContent(`${materialGlyph("route")}Routes4 / 10`);
  });

  it("opens the series on press", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <AchievementColumn series={makeSeries()} onPress={onPress} />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Routes, 4 of 10" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is disabled without onPress", async () => {
    await renderWithProviders(<AchievementColumn series={makeSeries()} />);

    expect(
      screen.getByRole("button", { name: "Routes, 4 of 10" }),
    ).toBeDisabled();
  });

  it("fills the progress bar to the progress ratio", async () => {
    await renderWithProviders(
      <AchievementColumn series={makeSeries({ progress: 0.4 })} />,
    );

    const [fill] = progressFill(screen.getByRole("button"));
    expect(fill).toHaveStyle({ width: "40%" });
  });

  it("has no progress bar when progress is unknown", async () => {
    await renderWithProviders(
      <AchievementColumn
        series={makeSeries({
          state: "earned",
          caption: "50 routes",
          progress: null,
        })}
      />,
    );

    expect(
      progressFill(screen.getByRole("button", { name: "Routes, 50 routes" })),
    ).toHaveLength(0);
  });

  it.each([
    ["locked", "text-secondary"],
    ["earned", "text-action-foreground"],
  ] as const)("styles the name of a %s series", async (state, nameClass) => {
    await renderWithProviders(
      <AchievementColumn
        series={makeSeries({ state, progress: null })}
        className="w-1/5"
      />,
    );

    expect(screen.getByText("Routes").props.className).toContain(nameClass);
  });
});
