import { screen } from "@testing-library/react-native";

import { LevelRow } from "@/components/profile/level-row";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "../ui/ui.helpers";
import { makeLevel } from "./achievements.helpers";

describe("LevelRow", () => {
  it("reads as one element with the title and subtitle", async () => {
    await renderWithProviders(
      <LevelRow
        level={makeLevel({
          state: "in-progress",
          title: "10 routes",
          subtitle: "4 / 10",
        })}
      />,
    );

    expect(screen.getByLabelText("10 routes, 4 of 10")).toHaveTextContent(
      "110 routes4 / 10",
    );
  });

  it("ticks an earned level and fills its number chip", async () => {
    await renderWithProviders(<LevelRow level={makeLevel({ level: 2 })} />);

    expect(screen.getByText(materialGlyph("check"))).toBeOnTheScreen();
    expect(screen.getByText("2").props.className).toContain(
      "text-level-chip-foreground",
    );
  });

  it.each([
    ["in-progress", "text-card-title"],
    ["locked", "text-card-muted"],
  ] as const)(
    "does not tick a %s level and colors its number %s",
    async (state, color) => {
      await renderWithProviders(
        <LevelRow level={makeLevel({ state, subtitle: "Locked" })} />,
      );

      expect(screen.queryByText(materialGlyph("check"))).not.toBeOnTheScreen();
      expect(screen.getByText("1").props.className).toContain(color);
    },
  );
});
