import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";

import { BackButton } from "@/components/ui/back-button";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

describe("BackButton", () => {
  it("is an accessible 'Go back' button", async () => {
    await renderWithProviders(<BackButton />);

    expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
  });

  it("navigates back by default", async () => {
    await renderWithProviders(<BackButton />);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("calls a custom handler instead of navigating back", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<BackButton onPress={onPress} />);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Go back" }));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 52],
    [40, 40],
  ])("draws the arrow at size %s", async (iconSize, expected) => {
    await renderWithProviders(<BackButton iconSize={iconSize} />);

    expect(screen.getByText(materialGlyph("keyboard-arrow-left"))).toHaveStyle({
      fontSize: expected,
    });
  });

  it("passes extra pressable props through", async () => {
    await renderWithProviders(
      <BackButton testID="back" disabled style={{ top: 10 }} />,
    );

    const button = screen.getByTestId("back");
    expect(button).toBeDisabled();
    expect(button).toHaveStyle({ top: 10 });
  });
});
