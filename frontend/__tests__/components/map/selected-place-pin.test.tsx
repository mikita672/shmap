import { render, screen } from "@testing-library/react-native";

import { SelectedPlacePin } from "@/components/map/selected-place-pin";

describe("SelectedPlacePin", () => {
  it("draws the outline first and the pin with its hole on top", async () => {
    await render(<SelectedPlacePin />);

    const paths = screen.container.queryAll(
      (node) => node.type === "RNSVGPath",
    );
    expect(paths).toHaveLength(2);
    const [outline, pin] = paths;

    // react-native-svg encodes "currentColor" as { type: 2 }.
    expect(outline).toHaveProp("stroke", { type: 2 });
    expect(outline).toHaveProp("strokeWidth", 56);
    expect(pin.props.stroke).toBeUndefined();
    expect(pin.props.d.startsWith(outline.props.d)).toBe(true);
    expect(pin.props.d).not.toBe(outline.props.d);
  });
});
