import { IconSymbol } from "@/components/ui/icon-symbol";
import { renderWithProviders } from "@/test/utils";

import { getHost } from "./ui.helpers";

// iOS resolves icon-symbol.ios.tsx, which draws native SF Symbols through expo-symbols.
const SYMBOL_VIEW = "ViewManagerAdapter_SymbolModule";

describe("IconSymbol (iOS SF Symbols)", () => {
  it("renders the named SF Symbol tinted with the colour, regular weight, 24 pt", async () => {
    await renderWithProviders(<IconSymbol name="house.fill" color="red" />);

    const symbol = getHost(SYMBOL_VIEW);
    expect(symbol).toHaveProp("name", "house.fill");
    expect(symbol).toHaveProp("tintColor", "red");
    expect(symbol).toHaveProp("weight", "regular");
    expect(symbol).toHaveProp("resizeMode", "scaleAspectFit");
    expect(symbol).toHaveStyle({ width: 24, height: 24 });
  });

  it("applies a custom size, weight and style", async () => {
    await renderWithProviders(
      <IconSymbol
        name="chevron.right"
        color="blue"
        size={17}
        weight="bold"
        style={{ marginRight: 3 }}
      />,
    );

    const symbol = getHost(SYMBOL_VIEW);
    expect(symbol).toHaveProp("name", "chevron.right");
    expect(symbol).toHaveProp("weight", "bold");
    expect(symbol).toHaveStyle({ width: 17, height: 17, marginRight: 3 });
  });
});
