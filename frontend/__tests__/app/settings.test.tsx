import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";

import { axiosError, axiosResponse, makeProfile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import SettingsScreen from "@/app/settings";
import { profileQueryOptions } from "@/hooks/useProfile";
import { getMe, updateMe } from "@/lib/api/users";
import type { ProfileResponse } from "@/lib/types/api";

import { deferred, endsWith, including } from "./screen.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

const privateAccountSwitch = () =>
  screen.getByRole("switch", { name: /Private account/ });
const hideFriendsSwitch = () =>
  screen.getByRole("switch", { name: /Hide friends list/ });
const logOutButtons = () =>
  screen.getAllByRole("button", { name: endsWith("Log out") });

async function renderSettings(profile: ProfileResponse = makeProfile()) {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(profile));
  const result = await renderWithProviders(<SettingsScreen />);
  await waitFor(() => expect(privateAccountSwitch()).toBeEnabled());
  return result;
}

async function openLogoutDialog() {
  await fireEvent.press(
    screen.getByRole("button", { name: endsWith("Log out") }),
  );
  expect(screen.getByText("Log out?")).toBeOnTheScreen();
  // The dialog's confirm button comes after the screen's Log out button.
  return logOutButtons().at(-1)!;
}

afterEach(() => {
  jest.useRealTimers();
});

describe("SettingsScreen", () => {
  it("shows the settings sections with the theme switch", async () => {
    await renderSettings();

    expect(screen.getByRole("heading", { name: "Settings" })).toBeOnTheScreen();
    for (const section of ["Appearance", "Privacy", "Account", "About"]) {
      expect(screen.getByText(section)).toBeOnTheScreen();
    }
    expect(
      screen.getByRole("button", { name: "Dark theme" }),
    ).toBeOnTheScreen();
    expect(logOutButtons()).toHaveLength(1);
  });

  it("disables the privacy switches until the profile has loaded", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<SettingsScreen />);

    expect(privateAccountSwitch()).toBeDisabled();
    expect(privateAccountSwitch()).not.toBeChecked();
    expect(hideFriendsSwitch()).toBeDisabled();
    expect(hideFriendsSwitch()).not.toBeChecked();
  });

  it.each([
    { privateAccount: false, friendsListHidden: false },
    { privateAccount: true, friendsListHidden: true },
    { privateAccount: true, friendsListHidden: false },
  ])(
    "reflects the saved privacy settings %o",
    async ({ privateAccount, friendsListHidden }) => {
      await renderSettings(makeProfile({ privateAccount, friendsListHidden }));

      expect(privateAccountSwitch().props.accessibilityState).toMatchObject({
        checked: privateAccount,
      });
      expect(hideFriendsSwitch().props.accessibilityState).toMatchObject({
        checked: friendsListHidden,
      });
    },
  );

  it("turns on the private account, showing the new value while saving", async () => {
    jest.useFakeTimers();
    const request =
      deferred<ReturnType<typeof axiosResponse<ProfileResponse>>>();
    jest.mocked(updateMe).mockReturnValue(request.promise);
    const { queryClient } = await renderSettings();

    await fireEvent.press(privateAccountSwitch());

    expect(updateMe).toHaveBeenCalledWith({ privateAccount: true });
    await waitFor(() => expect(privateAccountSwitch()).toBeChecked());
    expect(hideFriendsSwitch()).not.toBeChecked();

    // A second change while saving is ignored.
    await fireEvent.press(hideFriendsSwitch());
    expect(updateMe).toHaveBeenCalledTimes(1);

    const saved = makeProfile({ privateAccount: true });
    await act(async () => request.resolve(axiosResponse(saved)));

    await waitFor(() =>
      expect(queryClient.getQueryData(profileQueryOptions.queryKey)).toEqual(
        saved,
      ),
    );
    expect(privateAccountSwitch()).toBeChecked();
    // Deliver React Query's last (timer-scheduled) observer notification inside act.
    await act(() => jest.runOnlyPendingTimersAsync());
  });

  it("hides the friends list", async () => {
    jest
      .mocked(updateMe)
      .mockResolvedValue(
        axiosResponse(makeProfile({ friendsListHidden: true })),
      );
    await renderSettings();

    await fireEvent.press(hideFriendsSwitch());

    expect(updateMe).toHaveBeenCalledWith({ friendsListHidden: true });
    await waitFor(() => expect(hideFriendsSwitch()).toBeChecked());
    expect(privateAccountSwitch()).not.toBeChecked();
  });

  it("turns a setting off again", async () => {
    jest
      .mocked(updateMe)
      .mockResolvedValue(
        axiosResponse(
          makeProfile({ privateAccount: false, friendsListHidden: true }),
        ),
      );
    await renderSettings(
      makeProfile({ privateAccount: true, friendsListHidden: true }),
    );

    await fireEvent.press(privateAccountSwitch());

    expect(updateMe).toHaveBeenCalledWith({ privateAccount: false });
    await waitFor(() => expect(privateAccountSwitch()).not.toBeChecked());
    expect(hideFriendsSwitch()).toBeChecked();
  });

  it("goes back to the saved value and toasts when saving fails", async () => {
    jest
      .mocked(updateMe)
      .mockRejectedValue(axiosError(500, { message: "Server is down" }));
    await renderSettings();

    await fireEvent.press(privateAccountSwitch());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Server is down"),
    );
    expect(privateAccountSwitch()).not.toBeChecked();
  });

  it.each([
    ["Blocked users", "/blocked-users"],
    ["Change password", "/change-password"],
    ["Map data & licenses", "/map-data"],
  ])("opens %s", async (label, href) => {
    await renderSettings();

    await fireEvent.press(
      screen.getByRole("button", { name: including(label) }),
    );

    expect(router.push).toHaveBeenCalledWith(href);
  });

  it("changes the theme preference", async () => {
    const { theme } = await renderSettings();

    await fireEvent.press(screen.getByRole("button", { name: "Dark theme" }));

    expect(theme.setThemePreference).toHaveBeenCalledWith("dark");
  });

  it("asks before logging out and closes the dialog on cancel", async () => {
    const { auth } = await renderSettings();

    expect(screen.queryByText("Log out?")).not.toBeOnTheScreen();
    await openLogoutDialog();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText("Log out?")).not.toBeOnTheScreen();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("logs out after confirmation, showing progress meanwhile", async () => {
    const signOut = deferred<void>();
    const { auth } = await renderSettings();
    jest.mocked(auth.signOut).mockReturnValue(signOut.promise);

    const confirm = await openLogoutDialog();
    // fireEvent.press resolves with the handler's promise, which waits for signOut.
    const pressing = fireEvent.press(confirm);

    expect(
      await screen.findByRole("button", { name: endsWith("Logging out…") }),
    ).toBeDisabled();
    expect(auth.signOut).toHaveBeenCalledWith();

    // The dialog cannot be dismissed while logging out.
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Log out?")).toBeOnTheScreen();

    await act(async () => {
      signOut.resolve();
      await pressing;
    });

    expect(screen.queryByText("Logging out…")).not.toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts when logging out fails and lets the user try again", async () => {
    const { auth } = await renderSettings();
    jest.mocked(auth.signOut).mockRejectedValue(new Error("offline"));

    const confirm = await openLogoutDialog();
    await fireEvent.press(confirm);

    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't log out. Please try again.",
    );
    expect(logOutButtons().at(-1)).toBeEnabled();
  });

  it("goes back with the header back button", async () => {
    await renderSettings();

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
