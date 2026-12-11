import { AccountCircleIcon } from "@/components/ui/account-circle-icon";
import { renderWithProviders } from "@/test/utils";

import { getHost } from "./ui.helpers";

describe("AccountCircleIcon", () => {
  it("draws the Material account_circle glyph at the requested size", async () => {
    await renderWithProviders(<AccountCircleIcon size={30} />);

    const svg = getHost("RNSVGSvgViewAndroid");
    expect(svg).toHaveProp("width", 30);
    expect(svg).toHaveProp("height", 30);
    // Material Symbols viewBox "0 -960 960 960".
    expect(svg).toHaveProp("minX", 0);
    expect(svg).toHaveProp("minY", -960);
    expect(svg).toHaveProp("vbWidth", 960);
    expect(svg).toHaveProp("vbHeight", 960);

    const path = getHost("RNSVGPath");
    expect(path.props.d).toMatch(/^M234-276/);
  });

  it("fills the glyph with the current text colour so className colours apply", async () => {
    await renderWithProviders(
      <AccountCircleIcon size={24} className="text-avatar-foreground" />,
    );

    // react-native-svg encodes fill="currentColor" as { type: 2 }.
    expect(getHost("RNSVGPath")).toHaveProp("fill", { type: 2 });
  });
});
