import { screen } from "@testing-library/react-native";

import { AchievementChip } from "@/components/profile/achievement-chip";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "../ui/ui.helpers";

describe("AchievementChip", () => {
  it.each([undefined, false, true])(
    "draws the series icon (locked: %p)",
    async (locked) => {
      await renderWithProviders(
        <AchievementChip icon="route" locked={locked} className="h-7 w-7" />,
      );

      expect(screen.getByText(materialGlyph("route"))).toHaveStyle({
        fontSize: 18,
      });
    },
  );
});
