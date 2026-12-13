import { screen, userEvent } from "@testing-library/react-native";

import { QrCodeButton } from "@/components/ui/qr-code-button";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("QrCodeButton", () => {
  it("is a labelled QR code button that calls onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <QrCodeButton
        accessibilityLabel="Show profile QR code"
        onPress={onPress}
      />,
    );

    const button = screen.getByRole("button", { name: "Show profile QR code" });
    expect(screen.getByText(materialGlyph("qr-code-2"))).toHaveStyle({
      fontSize: 36,
    });
    await userEvent.setup().press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("can be disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <QrCodeButton
        accessibilityLabel="Scan QR code"
        disabled
        onPress={onPress}
        className="ml-2"
      />,
    );

    const button = screen.getByRole("button", { name: "Scan QR code" });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
