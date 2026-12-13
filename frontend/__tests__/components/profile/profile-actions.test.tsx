import { screen, userEvent } from "@testing-library/react-native";

import { ProfileActions } from "@/components/profile/profile-actions";
import { renderWithProviders } from "@/test/utils";

describe("ProfileActions", () => {
  it("wires each button to its handler", async () => {
    const handlers = {
      onShareProfile: jest.fn(),
      onShowQrCode: jest.fn(),
      onOpenSettings: jest.fn(),
      onEditProfile: jest.fn(),
    };
    await renderWithProviders(
      <ProfileActions {...handlers} style={{ marginTop: 4 }} />,
    );
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Share profile" }));
    await user.press(
      screen.getByRole("button", { name: "Show profile QR code" }),
    );
    await user.press(screen.getByRole("button", { name: "Settings" }));
    await user.press(screen.getByRole("button", { name: "Edit profile" }));

    for (const handler of Object.values(handlers))
      expect(handler).toHaveBeenCalledTimes(1);
  });

  it("renders all buttons without handlers", async () => {
    await renderWithProviders(<ProfileActions />);

    expect(screen.getAllByRole("button")).toHaveLength(4);
  });
});
