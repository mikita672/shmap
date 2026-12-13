import { screen } from "@testing-library/react-native";

import { IconSymbol } from "@/components/ui/icon-symbol";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

// Android and web: SF Symbol names are mapped to Material Icons.
describe("IconSymbol (Material Icons fallback)", () => {
  it.each([
    ["house.fill", "home"],
    ["paperplane.fill", "send"],
    ["chevron.left.forwardslash.chevron.right", "code"],
    ["chevron.right", "chevron-right"],
  ] as const)("maps %s to the Material %s icon", async (name, material) => {
    await renderWithProviders(<IconSymbol name={name} color="red" />);

    expect(screen.getByText(materialGlyph(material))).toBeOnTheScreen();
  });

  it("uses size 24 and the given colour by default", async () => {
    await renderWithProviders(<IconSymbol name="house.fill" color="#123456" />);

    expect(screen.getByText(materialGlyph("home"))).toHaveStyle({
      fontSize: 24,
      color: "#123456",
    });
  });

  it("applies a custom size and style; weight has no effect on Material icons", async () => {
    await renderWithProviders(
      <IconSymbol
        name="chevron.right"
        color="blue"
        size={32}
        weight="bold"
        style={{ marginLeft: 2 }}
      />,
    );

    expect(screen.getByText(materialGlyph("chevron-right"))).toHaveStyle({
      fontSize: 32,
      color: "blue",
      marginLeft: 2,
    });
  });
});
