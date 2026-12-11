import { act, screen, userEvent } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { toast } from "sonner-native";

import { ProfileInfo } from "@/components/profile/profile-info";
import { renderWithProviders } from "@/test/utils";

jest.mock("expo-clipboard");

describe("ProfileInfo", () => {
  it("shows the username and email", async () => {
    await renderWithProviders(
      <ProfileInfo username="jan" email="jan@example.com" />,
    );

    expect(screen.getByText("@jan")).toBeOnTheScreen();
    expect(screen.getByText("jan@example.com")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Verified account")).not.toBeOnTheScreen();
  });

  it("copies the username and confirms with a toast", async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    await renderWithProviders(
      <ProfileInfo username="jan" email="jan@example.com" className="mt-2" />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Copy username" }));
    await act(async () => {});

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("jan");
    expect(toast.success).toHaveBeenCalledWith("Username copied to clipboard!");
  });

  it("shows a pressable verified tick for verified accounts", async () => {
    const onVerifiedPress = jest.fn();
    await renderWithProviders(
      <ProfileInfo
        username="jan"
        email="jan@example.com"
        verified
        onVerifiedPress={onVerifiedPress}
      />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Verified account" }));

    expect(onVerifiedPress).toHaveBeenCalledTimes(1);
  });

  it("shows a plain verified tick without a handler", async () => {
    await renderWithProviders(
      <ProfileInfo username="jan" email="jan@example.com" verified />,
    );

    expect(screen.getByLabelText("Verified account")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Verified account" }),
    ).not.toBeOnTheScreen();
  });
});
