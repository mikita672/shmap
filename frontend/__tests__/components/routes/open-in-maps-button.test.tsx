import { fireEvent, render, screen } from "@testing-library/react-native";

import { OpenInMapsButton } from "@/components/routes/open-in-maps-button";
import { materialGlyph } from "./routes.helpers";

describe("OpenInMapsButton", () => {
  it.each([1, 10])(
    "opens map apps for a route with %i stops",
    async (stopCount) => {
      const onPress = jest.fn();
      await render(
        <OpenInMapsButton stopCount={stopCount} onPress={onPress} />,
      );

      const button = screen.getByRole("button", { name: /Open in maps/ });
      expect(button).toBeEnabled();
      expect(screen.getByText(materialGlyph("directions"))).toBeOnTheScreen();

      await fireEvent.press(button);

      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );

  it("asks to remove the stops over the map apps limit", async () => {
    const onPress = jest.fn();
    await render(<OpenInMapsButton stopCount={12} onPress={onPress} />);

    const button = screen.getByRole("button", {
      name: "Map apps take up to 10 stops · remove 2",
    });
    expect(button).toBeDisabled();
    expect(button.props.className).toContain("opacity-50");
    expect(
      screen.queryByText(materialGlyph("directions")),
    ).not.toBeOnTheScreen();

    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("is disabled without an onPress handler", async () => {
    await render(<OpenInMapsButton stopCount={2} />);

    expect(screen.getByRole("button", { name: /Open in maps/ })).toBeDisabled();
  });
});
