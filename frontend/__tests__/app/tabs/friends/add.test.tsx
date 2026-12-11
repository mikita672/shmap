import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";

import AddFriendsScreen from "@/app/(tabs)/friends/add";
import { getSentRequests } from "@/lib/api/friend-requests";
import { getFriendSuggestions } from "@/lib/api/friend-suggestions";
import { getMe, searchUsers } from "@/lib/api/users";
import {
  axiosResponse,
  makeFriendSuggestion,
  makeProfile,
  makeSearchResult,
  makeUser,
} from "@/test/fixtures";
import type { ProfileResponse } from "@/lib/types/api";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "../../../components/friends/friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friend-suggestions");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const kasia = makeUser({
  id: 8,
  username: "kasia",
  firstName: "Kasia",
  lastName: "Lewandowska",
});
const ola = makeUser({
  id: 7,
  username: "ola",
  firstName: "Ola",
  lastName: "Kowalczyk",
});

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .mocked(getMe)
    .mockResolvedValue(axiosResponse(makeProfile({ username: "jan" })));
  jest.mocked(getSentRequests).mockResolvedValue(axiosResponse([]));
  jest
    .mocked(getFriendSuggestions)
    .mockResolvedValue(axiosResponse([makeFriendSuggestion({ user: kasia })]));
  jest
    .mocked(searchUsers)
    .mockResolvedValue(axiosResponse([makeSearchResult({ user: ola })]));
});

afterEach(() => {
  jest.useRealTimers();
});

async function typeQuery(text: string) {
  await fireEvent.changeText(
    screen.getByPlaceholderText("Search by name or @username"),
    text,
  );
  await act(() => jest.advanceTimersByTimeAsync(300));
}

describe("app/(tabs)/friends/add", () => {
  it("shows suggestions until something is typed", async () => {
    await renderWithProviders(<AddFriendsScreen />);

    expect(
      screen.getByRole("heading", { name: "Add friends" }),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Kasia Lewandowska")).toBeOnTheScreen();
    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("keeps the suggestions for a lone @", async () => {
    await renderWithProviders(<AddFriendsScreen />);
    await screen.findByText("Kasia Lewandowska");

    await typeQuery(" @ ");

    expect(screen.getByText("Kasia Lewandowska")).toBeOnTheScreen();
    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("searches people once a name is typed", async () => {
    await renderWithProviders(<AddFriendsScreen />);
    await screen.findByText("Kasia Lewandowska");

    await typeQuery("ola");

    expect(await screen.findByText("Ola Kowalczyk")).toBeOnTheScreen();
    expect(screen.queryByText("Kasia Lewandowska")).not.toBeOnTheScreen();
    expect(searchUsers).toHaveBeenCalledWith("ola");
  });

  it("opens the QR scanner", async () => {
    await renderWithProviders(<AddFriendsScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Scan QR code" }));

    expect(router.push).toHaveBeenCalledWith("/scan");
  });

  it("shows my QR code once the profile has loaded", async () => {
    const me = deferred<AxiosResponse<ProfileResponse>>();
    jest.mocked(getMe).mockReturnValue(me.promise);
    await renderWithProviders(<AddFriendsScreen />);
    const button = () =>
      screen.getByRole("button", { name: "Show my QR code" });
    expect(button()).toBeDisabled();

    await act(async () =>
      me.resolve(axiosResponse(makeProfile({ username: "jan" }))),
    );
    await waitFor(() => expect(button()).toBeEnabled());

    await fireEvent.press(button());

    expect(
      screen.getByText("Scan to open my profile on Shmap"),
    ).toBeOnTheScreen();
    expect(screen.getByText("@jan")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(
      screen.queryByText("Scan to open my profile on Shmap"),
    ).not.toBeOnTheScreen();
  });
});
