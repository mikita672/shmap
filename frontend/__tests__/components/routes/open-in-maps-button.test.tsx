import { fireEvent, render, screen } from "@testing-library/react-native";

import { OpenInMapsButton } from "@/components/routes/open-in-maps-button";
import { materialGlyph } from "./routes.helpers";

describe("OpenInMapsButton", () => {
  it("opens the choice of map apps", async () => {
    const onPress = jest.fn();
    await render(<OpenInMapsButton onPress={onPress} />);

    expect(screen.getByText(materialGlyph("directions"))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /Open in maps/ }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
