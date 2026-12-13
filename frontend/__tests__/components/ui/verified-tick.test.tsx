import { screen, userEvent } from "@testing-library/react-native";

import { VerifiedTick } from "@/components/ui/verified-tick";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("VerifiedTick", () => {
  it("is a labelled, non-interactive icon without onPress", async () => {
    await renderWithProviders(<VerifiedTick />);

    const icon = screen.getByLabelText("Verified account");
    expect(icon).toHaveTextContent(materialGlyph("verified"));
    expect(icon).toHaveStyle({ fontSize: 24 });
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it.each([16, 24, 32] as const)("draws the %i px size", async (size) => {
    await renderWithProviders(
      <VerifiedTick size={size} iconClassName="text-white" />,
    );

    expect(screen.getByLabelText("Verified account")).toHaveStyle({
      fontSize: size,
    });
  });

  it("becomes a 'Verified account' button with onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <VerifiedTick onPress={onPress} className="ml-1" />,
    );

    const button = screen.getByRole("button", { name: "Verified account" });
    // The inner icon is hidden from screen readers so the label is read once.
    expect(screen.getByText(materialGlyph("verified"))).toHaveProp(
      "accessible",
      false,
    );
    await userEvent.setup().press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
