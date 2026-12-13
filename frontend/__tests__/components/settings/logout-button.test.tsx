import { screen, userEvent, within } from "@testing-library/react-native";

import { LogoutButton } from "@/components/settings/logout-button";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "../ui/ui.helpers";

describe("LogoutButton", () => {
  it("is a 'Log out' button with the logout icon", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<LogoutButton onPress={onPress} />);

    const button = screen.getByRole("button", { name: /Log out$/ });
    expect(within(button).getByText(materialGlyph("logout"))).toBeOnTheScreen();
    await userEvent.setup().press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses a custom label and can be disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <LogoutButton label="Log out everywhere" disabled onPress={onPress} />,
    );

    const button = screen.getByRole("button", { name: /Log out everywhere$/ });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
