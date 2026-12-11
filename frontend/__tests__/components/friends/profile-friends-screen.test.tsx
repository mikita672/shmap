import { fireEvent, screen } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { ProfileFriendsScreen } from "@/components/friends/profile-friends-screen";
import { getProfileFriends, getPublicProfile } from "@/lib/api/profiles";
import { getMe } from "@/lib/api/users";
import type { PublicProfileResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeProfile,
  makePublicProfile,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { createNoDelayQueryClient, isSpinnerShown } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/profiles");
jest.mock("@/lib/api/users");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const ewa = makeUser({
  id: 5,
  username: "ewa",
  firstName: "Ewa",
  lastName: "Mazur",
});
const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});

function profile(overrides: Partial<PublicProfileResponse> = {}) {
  return makePublicProfile({
    user: anna,
    ...overrides,
  } as Partial<PublicProfileResponse>);
}

/** The profile answers once, and its refetch (after a list error) never finishes. */
function profileOnce(value: PublicProfileResponse) {
  jest
    .mocked(getPublicProfile)
    .mockResolvedValueOnce(axiosResponse(value))
    .mockReturnValue(new Promise(() => {}));
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ username: "anna" });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(profile()));
});

function renderScreen() {
  return renderWithProviders(<ProfileFriendsScreen />, {
    queryClient: createNoDelayQueryClient(),
  });
}

describe("ProfileFriendsScreen", () => {
  it("shows the generic title and a spinner while everything loads", async () => {
    jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
    jest.mocked(getProfileFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(screen.getByRole("heading", { name: "Friends" })).toBeOnTheScreen();
    expect(isSpinnerShown()).toBe(true);
  });

  it("lists the person's friends under their name", async () => {
    jest.mocked(getProfileFriends).mockResolvedValue(axiosResponse([ewa]));
    await renderScreen();

    expect(await screen.findByText("Ewa Mazur")).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Anna's friends" }),
    ).toBeOnTheScreen();
  });

  it("shows an empty note about their friends", async () => {
    jest.mocked(getProfileFriends).mockResolvedValue(axiosResponse([]));
    await renderScreen();

    expect(await screen.findByText("No friends yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Their friends will show up here"),
    ).toBeOnTheScreen();
  });

  it("uses your own wording for your profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(axiosResponse(profile({ relationship: "SELF" })));
    jest.mocked(getProfileFriends).mockResolvedValue(axiosResponse([]));
    await renderScreen();

    expect(
      await screen.findByText("Your friends will show up here"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Your friends" }),
    ).toBeOnTheScreen();
  });

  it("shows the unavailable card for a missing profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockRejectedValue(axiosError(404, { code: "USER_NOT_FOUND" }));
    jest.mocked(getProfileFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This profile isn't available"),
    ).toBeOnTheScreen();
  });

  it.each([
    ["USER_NOT_FOUND", "This profile isn't available"],
    ["PRIVATE_ACCOUNT", "This account is private"],
    ["FRIENDS_LIST_HIDDEN", "This friends list is hidden"],
  ])("shows a note when the list fails with %s", async (code, title) => {
    profileOnce(profile());
    jest.mocked(getProfileFriends).mockRejectedValue(axiosError(403, { code }));
    await renderScreen();

    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  it("shows the private note for a preview-only profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(axiosResponse(profile({ previewOnly: true })));
    jest.mocked(getProfileFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This account is private"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Become friends to see their friends"),
    ).toBeOnTheScreen();
  });

  it("shows the hidden note when the profile hides its friends list", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(axiosResponse(profile({ friendsListVisible: false })));
    jest.mocked(getProfileFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This friends list is hidden"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Only they can see who their friends are"),
    ).toBeOnTheScreen();
  });

  it("shows other errors and retries", async () => {
    jest
      .mocked(getProfileFriends)
      .mockRejectedValue(axiosError(500, { message: "Boom" }));
    await renderScreen();

    expect(await screen.findByText("Boom")).toBeOnTheScreen();
    jest.mocked(getProfileFriends).mockResolvedValue(axiosResponse([ewa]));
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Ewa Mazur")).toBeOnTheScreen();
  });
});
