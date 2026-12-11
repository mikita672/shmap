import { screen } from "@testing-library/react-native";

import { GroupAvatar } from "@/components/ui/group-avatar";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("GroupAvatar", () => {
  it.each([
    [undefined, 48, 24],
    [64, 64, 32],
  ])(
    "draws a %s-px circle with a half-size groups glyph",
    async (size, circle, glyph) => {
      await renderWithProviders(<GroupAvatar size={size} testID="group" />);

      expect(screen.getByTestId("group")).toHaveStyle({
        width: circle,
        height: circle,
      });
      expect(screen.getByText(materialGlyph("groups"))).toHaveStyle({
        fontSize: glyph,
      });
    },
  );

  it("merges a custom style and passes view props through", async () => {
    await renderWithProviders(
      <GroupAvatar
        testID="group"
        accessibilityLabel="Weekend crew"
        style={{ opacity: 0.5 }}
      />,
    );

    const avatar = screen.getByLabelText("Weekend crew");
    expect(avatar).toBe(screen.getByTestId("group"));
    expect(avatar).toHaveStyle({ width: 48, opacity: 0.5 });
  });
});
