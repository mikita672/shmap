import React from "react";
import { Share } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { toast } from "sonner-native";

import {
  axiosError,
  axiosResponse,
  makeAchievement,
  makeProfile,
  makePublicProfile,
  makeUser,
  networkError,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import ProfileScreen from "@/app/profile";
import { getProfileAchievements, getPublicProfile } from "@/lib/api/profiles";
import { getMe, removeAvatar } from "@/lib/api/users";
import type { ProfileResponse } from "@/lib/types/api";

import { deferred } from "./screen.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-clipboard");
jest.mock("@/lib/api/users");
jest.mock("@/lib/api/profiles");

const PROFILE = makeProfile({ username: "jan", email: "jan@example.com" });

function mockProfileApis(profile: ProfileResponse = PROFILE) {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(profile));
  jest.mocked(getPublicProfile).mockResolvedValue(
    axiosResponse(
      makePublicProfile({
        user: makeUser({ id: profile.id, username: profile.username }),
        routesCount: 4,
        distanceMeters: 12_500,
        friendsCount: 1,
      }),
    ),
  );
  jest
    .mocked(getProfileAchievements)
    .mockResolvedValue(
      axiosResponse([makeAchievement({ achievement: "ROUTES_1" })]),
    );
}

async function renderProfile(profile: ProfileResponse = PROFILE) {
  mockProfileApis(profile);
  const result = await renderWithProviders(<ProfileScreen />);
  expect(await screen.findByText(`@${profile.username}`)).toBeOnTheScreen();
  return result;
}

afterEach(() => {
  jest.useRealTimers();
});

describe("ProfileScreen loading and errors", () => {
  it("shows a spinner while the profile loads", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));

    await renderWithProviders(<ProfileScreen />);

    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText(/^@/)).not.toBeOnTheScreen();
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("shows the error with a retry that loads the profile", async () => {
    mockProfileApis();
    jest.mocked(getMe).mockRejectedValueOnce(networkError());

    await renderWithProviders(<ProfileScreen />);

    expect(
      await screen.findByText(
        "Unable to connect to the server. Please check your internet connection.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("@jan")).toBeOnTheScreen();
    expect(getMe).toHaveBeenCalledTimes(2);
  });

  it("goes back from the error state", async () => {
    jest
      .mocked(getMe)
      .mockRejectedValue(axiosError(500, { message: "Server is down" }));
    await renderWithProviders(<ProfileScreen />);
    expect(await screen.findByText("Server is down")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe("ProfileScreen content", () => {
  it("shows the username, email, stats and achievements", async () => {
    await renderProfile();

    expect(screen.getByText("jan@example.com")).toBeOnTheScreen();
    expect(await screen.findByText("routes")).toBeOnTheScreen();
    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(screen.getByText("distance")).toBeOnTheScreen();
    expect(screen.getByText("friend")).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: "1 of 11 achievements" }),
    ).toBeOnTheScreen();
    expect(getPublicProfile).toHaveBeenCalledWith("jan");
    expect(getProfileAchievements).toHaveBeenCalledWith("jan");
  });

  it("opens the routes and friends lists from the stats", async () => {
    await renderProfile();

    await fireEvent.press(await screen.findByText("routes"));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/user/[username]/routes",
      params: { username: "jan" },
    });

    await fireEvent.press(screen.getByText("distance"));
    expect(router.push).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByText("friend"));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/user/[username]/friends",
      params: { username: "jan" },
    });
  });

  it("shows nothing in place of stats and achievements while they load", async () => {
    jest.mocked(getMe).mockResolvedValue(axiosResponse(PROFILE));
    jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
    jest.mocked(getProfileAchievements).mockReturnValue(new Promise(() => {}));

    await renderWithProviders(<ProfileScreen />);
    expect(await screen.findByText("@jan")).toBeOnTheScreen();

    expect(screen.queryByText("routes")).not.toBeOnTheScreen();
    expect(screen.queryByText("achievements")).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeOnTheScreen();
  });

  it("offers a retry when the stats fail to load", async () => {
    mockProfileApis();
    jest
      .mocked(getPublicProfile)
      .mockRejectedValueOnce(
        axiosError(500, { message: "Stats are unavailable" }),
      );

    await renderWithProviders(<ProfileScreen />);

    expect(await screen.findByText("Stats are unavailable")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("routes")).toBeOnTheScreen();
    expect(getPublicProfile).toHaveBeenCalledTimes(2);
  });

  it("offers a retry when the achievements fail to load", async () => {
    // The achievements query retries twice on its own; fake timers skip the delays.
    jest.useFakeTimers();
    mockProfileApis();
    jest
      .mocked(getProfileAchievements)
      .mockRejectedValue(
        axiosError(500, { message: "Achievements are unavailable" }),
      );

    await renderWithProviders(<ProfileScreen />);

    expect(
      await screen.findByText(
        "Achievements are unavailable",
        {},
        { timeout: 10_000 },
      ),
    ).toBeOnTheScreen();
    expect(getProfileAchievements).toHaveBeenCalledTimes(3);

    jest
      .mocked(getProfileAchievements)
      .mockResolvedValue(axiosResponse([makeAchievement()]));
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", { name: "1 of 11 achievements" }),
    ).toBeOnTheScreen();
  });

  it("opens settings and the profile editor", async () => {
    await renderProfile();

    await fireEvent.press(screen.getByRole("button", { name: "Settings" }));
    expect(router.push).toHaveBeenCalledWith("/settings");

    await fireEvent.press(screen.getByRole("button", { name: "Edit profile" }));
    expect(router.push).toHaveBeenCalledWith("/edit-profile");
  });

  it("goes back with the back button", async () => {
    await renderProfile();

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe("ProfileScreen sharing", () => {
  it("shares the profile link", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({
      action: Share.sharedAction,
      activityType: undefined,
    });
    await renderProfile();

    await fireEvent.press(
      screen.getByRole("button", { name: "Share profile" }),
    );

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(share).toHaveBeenCalledWith(
      {
        title: "Shmap profile",
        message: "Add me on Shmap! https://shmap.dev/u/jan",
      },
      { dialogTitle: "Share profile", subject: "My Shmap profile" },
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts when the share dialog cannot open", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("no activity"));
    await renderProfile();

    await fireEvent.press(
      screen.getByRole("button", { name: "Share profile" }),
    );

    expect(toast.error).toHaveBeenCalledWith("Couldn't open the share dialog");
  });

  it("shows and closes the profile QR code", async () => {
    await renderProfile();
    const qrLabel = "QR code linking to https://shmap.dev/u/jan";
    expect(screen.queryByLabelText(qrLabel)).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Show profile QR code" }),
    );
    expect(screen.getByLabelText(qrLabel)).toBeOnTheScreen();
    expect(screen.getByText("Jan Kowalski")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByLabelText(qrLabel)).not.toBeOnTheScreen();
  });
});

describe("ProfileScreen verified badge", () => {
  it("has no verified badge for an unverified account", async () => {
    await renderProfile(makeProfile({ verified: false }));

    expect(
      screen.queryByRole("button", { name: "Verified account" }),
    ).not.toBeOnTheScreen();
  });

  it("explains the verified badge in a popup", async () => {
    await renderProfile(
      makeProfile({ verified: true, firstName: "Jan", lastName: "Kowalski" }),
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Verified account" }),
    );
    const explanation =
      "Shmap confirmed that this account belongs to Jan Kowalski";
    expect(screen.getByText(explanation)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText(explanation)).not.toBeOnTheScreen();
  });
});

describe("ProfileScreen avatar", () => {
  it("opens the avatar sheet without a remove option when there is no avatar", async () => {
    await renderProfile(makeProfile({ avatarUrl: null }));

    await fireEvent.press(
      screen.getByRole("button", { name: "Change avatar" }),
    );

    expect(screen.getByText("Change Profile Photo")).toBeOnTheScreen();
    expect(screen.queryByText("Remove Photo")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Cancel"));
    expect(screen.queryByText("Change Profile Photo")).not.toBeOnTheScreen();
  });

  it("removes the avatar, showing progress on the avatar meanwhile", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<ProfileResponse>>>();
    jest.mocked(removeAvatar).mockReturnValue(request.promise);
    await renderProfile(
      makeProfile({ avatarUrl: "https://cdn.shmap.test/a.jpg" }),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Edit avatar" }));
    await fireEvent.press(screen.getByText("Remove Photo"));

    expect(screen.queryByText("Change Profile Photo")).not.toBeOnTheScreen();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Change avatar" }),
      ).toBeDisabled(),
    );
    expect(removeAvatar).toHaveBeenCalledTimes(1);

    await act(async () =>
      request.resolve(axiosResponse(makeProfile({ avatarUrl: null }))),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Avatar removed"),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Change avatar" }),
      ).toBeEnabled(),
    );
  });
});
