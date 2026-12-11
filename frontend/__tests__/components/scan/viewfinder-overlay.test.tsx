import { Dimensions } from "react-native";
import { screen } from "@testing-library/react-native";

import { ViewfinderOverlay } from "@/components/scan/viewfinder-overlay";
import { renderWithProviders } from "@/test/utils";

import { getHost } from "../ui/ui.helpers";

describe("ViewfinderOverlay", () => {
  const { width, height } = Dimensions.get("window");
  // A 260 px window centred horizontally and 40 px above the vertical centre.
  const left = (width - 260) / 2;
  const top = (height - 260) / 2 - 40;

  it("dims the whole screen except a rounded square window", async () => {
    await renderWithProviders(<ViewfinderOverlay />);

    const svg = getHost("RNSVGSvgViewAndroid");
    expect(svg).toHaveProp("width", width);
    expect(svg).toHaveProp("height", height);

    const d: string = getHost("RNSVGPath").props.d;
    expect(d.startsWith(`M0 0H${width}V${height}H0Z`)).toBe(true);
    expect(d).toContain(`M${left + 28} ${top}H${left + 260 - 28}`);
    expect(d.endsWith(`A28 28 0 0 1 ${left + 28} ${top}Z`)).toBe(true);
  });

  it("shows the hint 28 px below the window", async () => {
    await renderWithProviders(<ViewfinderOverlay />);

    expect(screen.getByText("Point at a Shmap QR code")).toHaveStyle({
      top: top + 260 + 28,
    });
  });

  it("frames the window with a 4 px border outside it", async () => {
    await renderWithProviders(<ViewfinderOverlay />);

    const [frame] = screen.container.queryAll(
      (node) => node.type === "View" && node.props.style?.width === 268,
    );
    expect(frame).toHaveStyle({
      left: left - 4,
      top: top - 4,
      width: 268,
      height: 268,
    });
  });

  it("lets touches pass through to the camera", async () => {
    await renderWithProviders(<ViewfinderOverlay />);

    const root = getHost("RNSVGSvgViewAndroid").parent;
    expect(root).toHaveStyle({ pointerEvents: "none", position: "absolute" });
  });
});
