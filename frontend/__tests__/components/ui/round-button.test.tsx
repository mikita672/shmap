import { screen, userEvent, within } from "@testing-library/react-native";

import { RoundButton } from "@/components/ui/round-button";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("RoundButton", () => {
  it("is a labelled icon button that calls onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <RoundButton
        icon="chat-bubble-outline"
        accessibilityLabel="Message Anna"
        onPress={onPress}
      />,
    );

    const button = screen.getByRole("button", { name: "Message Anna" });
    expect(
      within(button).getByText(materialGlyph("chat-bubble-outline")),
    ).toHaveStyle({
      fontSize: 24,
    });
    await userEvent.setup().press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("cannot be pressed while disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <RoundButton
        icon="close"
        accessibilityLabel="Close"
        disabled
        onPress={onPress}
      />,
    );

    const button = screen.getByRole("button", { name: "Close" });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows no badge by default", async () => {
    await renderWithProviders(
      <RoundButton icon="notifications" accessibilityLabel="Requests" />,
    );

    expect(screen.queryByText(/\d/)).not.toBeOnTheScreen();
  });

  it.each([
    [3, "3"],
    [120, "99+"],
  ])("shows a badge with a count of %i", async (badge, text) => {
    await renderWithProviders(
      <RoundButton
        icon="notifications"
        accessibilityLabel="Requests"
        badge={badge}
      />,
    );

    expect(
      within(screen.getByRole("button", { name: "Requests" })).getByText(text),
    ).toBeOnTheScreen();
  });

  it.each([
    ["filled", "lg"],
    ["tonal", "md"],
    ["surface", "default"],
  ] as const)("renders the %s variant at %s size", async (variant, size) => {
    await renderWithProviders(
      <RoundButton
        icon="check"
        accessibilityLabel="Accept"
        variant={variant}
        size={size}
        className="ml-1"
        iconClassName="text-white"
      />,
    );

    expect(screen.getByRole("button", { name: "Accept" })).toBeEnabled();
  });
});
