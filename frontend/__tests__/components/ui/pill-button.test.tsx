import { screen, userEvent } from "@testing-library/react-native";

import { PillButton } from "@/components/ui/pill-button";
import { renderWithProviders } from "@/test/utils";

describe("PillButton", () => {
  it("is a labelled button that calls onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<PillButton label="Add" onPress={onPress} />);

    await userEvent.setup().press(screen.getByRole("button", { name: "Add" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses an accessibility label when one is given", async () => {
    await renderWithProviders(
      <PillButton label="Add" accessibilityLabel="Add Anna" />,
    );

    expect(screen.getByRole("button", { name: "Add Anna" })).toBeOnTheScreen();
  });

  it("cannot be pressed while disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <PillButton label="Add" disabled onPress={onPress} />,
    );

    const button = screen.getByRole("button", { name: "Add" });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, "text-action-chip-foreground"],
    ["filled", "text-action-chip-foreground"],
    ["tonal", "text-action-tonal-foreground"],
  ] as const)("styles the %s variant label", async (variant, textClass) => {
    await renderWithProviders(<PillButton label="Unblock" variant={variant} />);

    expect(screen.getByText("Unblock").props.className).toContain(textClass);
  });
});
