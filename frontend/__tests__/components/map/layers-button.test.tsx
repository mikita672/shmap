import { fireEvent, screen } from "@testing-library/react-native";

import { LayersButton } from "@/components/map/layers-button";
import { Ionicons } from "@/lib/icons";
import { renderWithProviders } from "@/test/utils";

const glyph = (name: keyof typeof Ionicons.glyphMap) =>
  String.fromCodePoint(Ionicons.glyphMap[name] as number);

const spinners = () =>
  screen.container.queryAll((node) => node.type === "ActivityIndicator");

describe("LayersButton", () => {
  it("shows a checked switch with the filled layers icon when the layer is on", async () => {
    await renderWithProviders(<LayersButton on onPress={jest.fn()} />);

    const button = screen.getByRole("switch", { name: "Friends' routes" });
    expect(button).toBeChecked();
    expect(button).not.toBeBusy();
    expect(screen.getByText(glyph("layers"))).toBeOnTheScreen();
    expect(spinners()).toHaveLength(0);
  });

  it("shows an unchecked switch with the outline icon when the layer is off", async () => {
    await renderWithProviders(<LayersButton on={false} onPress={jest.fn()} />);

    const button = screen.getByRole("switch", { name: "Friends' routes" });
    expect(button).not.toBeChecked();
    expect(screen.getByText(glyph("layers-outline"))).toBeOnTheScreen();
  });

  it("shows a busy spinner instead of the icon while the routes load", async () => {
    await renderWithProviders(<LayersButton on loading onPress={jest.fn()} />);

    const button = screen.getByRole("switch", { name: "Friends' routes" });
    expect(button).toBeBusy();
    expect(button).toBeChecked();
    expect(spinners()).toHaveLength(1);
    expect(screen.queryByText(glyph("layers"))).toBeNull();
  });

  it("calls onPress when tapped", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<LayersButton on={false} onPress={onPress} />);

    await fireEvent.press(
      screen.getByRole("switch", { name: "Friends' routes" }),
    );

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
