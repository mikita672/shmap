import { act, screen, userEvent } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";

import { ProfileQrModal } from "@/components/profile/profile-qr-modal";
import { makeProfile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  pressPopupBackdrop,
  queryAllHosts,
  requestModalClose,
} from "../ui/ui.helpers";

jest.mock("expo-clipboard");

const profile = makeProfile({
  firstName: "Jan",
  lastName: "Kowalski",
  username: "jan",
  avatarUrl: null,
});

describe("ProfileQrModal", () => {
  it("renders nothing while hidden", async () => {
    await renderWithProviders(
      <ProfileQrModal visible={false} onClose={jest.fn()} profile={profile} />,
    );

    expect(screen.queryByText("Jan Kowalski")).not.toBeOnTheScreen();
  });

  it("shows the name, username and a QR code of the profile link", async () => {
    await renderWithProviders(
      <ProfileQrModal visible onClose={jest.fn()} profile={profile} />,
    );

    expect(screen.getByText("Jan Kowalski")).toBeOnTheScreen();
    expect(screen.getByText("@jan")).toBeOnTheScreen();
    expect(
      screen.getByText("Scan to open my profile on Shmap"),
    ).toBeOnTheScreen();
    const qr = screen.getByLabelText(
      "QR code linking to https://shmap.dev/u/jan",
    );
    expect(qr).toHaveProp("accessibilityRole", "image");
    const [svg] = qr.queryAll((n) => n.type === "RNSVGSvgViewAndroid");
    expect(svg).toHaveProp("width", 208);
  });

  it("shows the profile photo when there is one", async () => {
    await renderWithProviders(
      <ProfileQrModal
        visible
        onClose={jest.fn()}
        profile={{ ...profile, avatarUrl: "https://cdn.shmap.test/jan.jpg" }}
      />,
    );

    expect(queryAllHosts("ViewManagerAdapter_ExpoImage")[0]).toHaveProp(
      "source",
      [{ uri: "https://cdn.shmap.test/jan.jpg" }],
    );
  });

  it("copies the profile link and confirms on the button", async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    await renderWithProviders(
      <ProfileQrModal visible onClose={jest.fn()} profile={profile} />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Copy link" }));
    await act(async () => {});

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      "https://shmap.dev/u/jan",
    );
    expect(screen.getByRole("button", { name: "Copied" })).toBeOnTheScreen();
    expect(screen.queryByText("Copy link")).not.toBeOnTheScreen();
  });

  it.each([
    [
      "the close button",
      () =>
        userEvent.setup().press(screen.getByRole("button", { name: "Close" })),
    ],
    ["the backdrop", pressPopupBackdrop],
    ["the Android back button", requestModalClose],
  ])("closes from %s", async (_how, dismiss) => {
    const onClose = jest.fn();
    await renderWithProviders(
      <ProfileQrModal visible onClose={onClose} profile={profile} />,
    );

    await dismiss();

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
