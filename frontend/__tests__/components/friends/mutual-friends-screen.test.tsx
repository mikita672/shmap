import { fireEvent, screen } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { MutualFriendsScreen } from "@/components/friends/mutual-friends-screen";
import { getMutualFriends, getPublicProfile } from "@/lib/api/profiles";
import { getMe } from "@/lib/api/users";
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

const notFound = () =>
  axiosError(404, { code: "USER_NOT_FOUND", message: "User not found" });
const ewa = makeUser({
  id: 5,
  username: "ewa",
  firstName: "Ewa",
  lastName: "Mazur",
});

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ username: "anna" });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest
    .mocked(getPublicProfile)
    .mockResolvedValue(axiosResponse(makePublicProfile()));
});

function renderScreen() {
  return renderWithProviders(<MutualFriendsScreen />, {
    queryClient: createNoDelayQueryClient(),
  });
}

describe("MutualFriendsScreen", () => {
  it("shows a spinner while the list loads", async () => {
    jest.mocked(getMutualFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      screen.getByRole("heading", { name: "Mutual friends" }),
    ).toBeOnTheScreen();
    expect(isSpinnerShown()).toBe(true);
  });

  it("lists mutual friends", async () => {
    jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse([ewa]));
    await renderScreen();

    expect(await screen.findByText("Ewa Mazur")).toBeOnTheScreen();
    expect(getMutualFriends).toHaveBeenCalledWith("anna");
  });

  it("shows an empty note without mutual friends", async () => {
    jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse([]));
    await renderScreen();

    expect(await screen.findByText("No mutual friends")).toBeOnTheScreen();
    expect(
      screen.getByText("You don't share any friends yet"),
    ).toBeOnTheScreen();
  });

  it("shows the unavailable card when the profile is gone", async () => {
    jest.mocked(getPublicProfile).mockRejectedValue(notFound());
    jest.mocked(getMutualFriends).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This profile isn't available"),
    ).toBeOnTheScreen();
  });

  it("shows the unavailable card when the list says the user is gone", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValueOnce(axiosResponse(makePublicProfile()))
      .mockReturnValue(new Promise(() => {}));
    jest.mocked(getMutualFriends).mockRejectedValue(notFound());
    await renderScreen();

    expect(
      await screen.findByText("This profile isn't available"),
    ).toBeOnTheScreen();
  });

  it("shows other errors and retries", async () => {
    jest
      .mocked(getMutualFriends)
      .mockRejectedValue(axiosError(500, { message: "Boom" }));
    await renderScreen();

    expect(await screen.findByText("Boom")).toBeOnTheScreen();
    jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse([ewa]));
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Ewa Mazur")).toBeOnTheScreen();
  });
});
