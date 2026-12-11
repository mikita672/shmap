import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router, useLocalSearchParams, useSegments } from "expo-router";

import { UserProfileScreen } from "@/components/friends/user-profile-screen";
import { blockUser } from "@/lib/api/blocks";
import { sendFriendRequest } from "@/lib/api/friend-requests";
import { getMutualFriends, getPublicProfile } from "@/lib/api/profiles";
import { formatMonthYear } from "@/lib/format-date";
import { formatTotalDistance } from "@/lib/route-format";
import type { PublicProfileResponse } from "@/lib/types/api";
import {
  FIXED_DATE,
  axiosError,
  axiosResponse,
  makePublicProfile,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  avatarPhotoUris,
  createNoDelayQueryClient,
  getScrollView,
  isSpinnerShown,
} from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/profiles");
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/blocks");
jest.mock("@/lib/api/chats");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
  avatarUrl: "https://cdn.test/anna.jpg",
});

function profile(overrides: Partial<PublicProfileResponse> = {}) {
  return makePublicProfile({
    user: anna,
    bio: "Walks every weekend",
    routesCount: 2,
    distanceMeters: 12_500,
    friendsCount: 3,
    ...overrides,
  } as Partial<PublicProfileResponse>);
}

function stranger(overrides: Partial<PublicProfileResponse> = {}) {
  return profile({
    relationship: "NONE",
    requestId: null,
    friendsSince: null,
    ...overrides,
  } as Partial<PublicProfileResponse>);
}

function mockProfile(value: PublicProfileResponse) {
  jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(value));
}

async function renderScreen() {
  const view = await renderWithProviders(<UserProfileScreen />, {
    queryClient: createNoDelayQueryClient(),
  });
  return view;
}

async function renderLoaded(value: PublicProfileResponse) {
  mockProfile(value);
  const view = await renderScreen();
  await screen.findByText(`@${value.user.username}`);
  return view;
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ username: "anna" });
  jest.mocked(useSegments).mockReturnValue(["(tabs)", "friends"] as never);
  jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse([]));
});

describe("UserProfileScreen", () => {
  describe("loading and errors", () => {
    it("shows a spinner and only the back button while loading", async () => {
      jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      expect(isSpinnerShown()).toBe(true);
      expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /More actions/ }),
      ).not.toBeOnTheScreen();
      expect(getMutualFriends).not.toHaveBeenCalled();
    });

    it("redirects to your own profile screen", async () => {
      mockProfile(profile({ relationship: "SELF" }));
      await renderScreen();

      expect(await screen.findByTestId("redirect")).toHaveProp(
        "href",
        "/profile",
      );
    });

    it("shows the unavailable card for a missing profile", async () => {
      jest
        .mocked(getPublicProfile)
        .mockRejectedValue(axiosError(404, { code: "USER_NOT_FOUND" }));
      await renderScreen();

      expect(
        await screen.findByText("This profile isn't available"),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Retry" }),
      ).not.toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /More actions/ }),
      ).not.toBeOnTheScreen();
    });

    it("shows the error instead when re-checking a missing profile fails", async () => {
      jest
        .mocked(getPublicProfile)
        .mockRejectedValueOnce(axiosError(404, { code: "USER_NOT_FOUND" }))
        .mockRejectedValue(axiosError(500, { message: "Server unavailable" }));
      const { queryClient } = await renderScreen();
      await screen.findByText("This profile isn't available");

      await act(() =>
        queryClient.refetchQueries({ queryKey: ["profiles", "anna"] }),
      );

      expect(await screen.findByText("Server unavailable")).toBeOnTheScreen();
      expect(
        screen.queryByText("This profile isn't available"),
      ).not.toBeOnTheScreen();
    });

    it("shows a load error and retries", async () => {
      jest
        .mocked(getPublicProfile)
        .mockRejectedValueOnce(
          axiosError(500, { message: "Server unavailable" }),
        )
        .mockResolvedValue(axiosResponse(profile()));
      await renderScreen();

      expect(await screen.findByText("Server unavailable")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(await screen.findByText("@anna")).toBeOnTheScreen();
    });
  });

  describe("friend profile", () => {
    it("shows the person, bio, stats, friendship date and friend actions", async () => {
      await renderLoaded(profile());

      expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
      expect(screen.getByText("Walks every weekend")).toBeOnTheScreen();
      expect(avatarPhotoUris()).toEqual(["https://cdn.test/anna.jpg"]);
      expect(
        screen.getByRole("button", { name: "2 routes" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("button", {
          name: `${formatTotalDistance(12_500)} distance`,
        }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "3 friends" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(`Friends since ${formatMonthYear(FIXED_DATE)}`),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Message" })).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Add to favorites" }),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Add friend" }),
      ).not.toBeOnTheScreen();
      expect(screen.queryByText(/mutual/)).not.toBeOnTheScreen();
      expect(getMutualFriends).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("button", { name: "Verified account" }),
      ).not.toBeOnTheScreen();
    });

    it("opens the routes and friends lists in the Friends tab", async () => {
      await renderLoaded(profile());

      await fireEvent.press(screen.getByRole("button", { name: "2 routes" }));
      await fireEvent.press(screen.getByRole("button", { name: "3 friends" }));

      expect(router.push).toHaveBeenNthCalledWith(1, {
        pathname: "/friends/profile/[username]/routes",
        params: { username: "anna" },
      });
      expect(router.push).toHaveBeenNthCalledWith(2, {
        pathname: "/friends/profile/[username]/friends",
        params: { username: "anna" },
      });
    });

    it("opens the lists in the root stack outside the Friends tab", async () => {
      jest.mocked(useSegments).mockReturnValue(["user", "[username]"] as never);
      await renderLoaded(profile());

      await fireEvent.press(screen.getByRole("button", { name: "2 routes" }));

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/user/[username]/routes",
        params: { username: "anna" },
      });
    });

    it("does not open a hidden friends list", async () => {
      await renderLoaded(profile({ friendsListVisible: false }));

      expect(
        screen.queryByRole("button", { name: "3 friends" }),
      ).not.toBeOnTheScreen();
      expect(screen.getByText("friends")).toBeOnTheScreen();
    });

    it("shows the verified tick and its popup", async () => {
      await renderLoaded(profile({ user: { ...anna, verified: true } }));

      await fireEvent.press(
        screen.getByRole("button", { name: "Verified account" }),
      );
      expect(
        screen.getByText(
          "Shmap confirmed that this account belongs to Anna Nowak",
        ),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      expect(
        screen.queryByText(
          "Shmap confirmed that this account belongs to Anna Nowak",
        ),
      ).not.toBeOnTheScreen();
    });

    it("refreshes the profile on pull to refresh", async () => {
      const { queryClient } = await renderLoaded(profile());
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await userEvent.setup().pullToRefresh(getScrollView());

      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["profiles", "anna"],
      });
      await waitFor(() => expect(getPublicProfile).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(getScrollView().props.refreshControl.props.refreshing).toBe(
          false,
        ),
      );
    });

    it("opens the friend actions menu and goes back after blocking", async () => {
      jest.mocked(blockUser).mockResolvedValue(axiosResponse(undefined));
      await renderLoaded(profile());

      await fireEvent.press(
        screen.getByRole("button", { name: "More actions for Anna Nowak" }),
      );
      expect(
        screen.getByRole("menuitem", { name: "Remove friend" }),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));
      await fireEvent.press(screen.getByRole("button", { name: /Block$/ }));

      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(blockUser).toHaveBeenCalledWith(2);
    });
  });

  describe("other people", () => {
    it("shows mutual friends and opens their list", async () => {
      const ewa = makeUser({
        id: 5,
        username: "ewa",
        avatarUrl: "https://cdn.test/ewa.jpg",
      });
      jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse([ewa]));
      await renderLoaded(stranger({ mutualFriendsCount: 1, bio: null }));

      expect(
        await screen.findByRole("button", { name: "1 mutual friend" }),
      ).toBeOnTheScreen();
      await waitFor(() =>
        expect(avatarPhotoUris()).toEqual([
          "https://cdn.test/anna.jpg",
          "https://cdn.test/ewa.jpg",
        ]),
      );
      expect(screen.queryByText(/Friends since/)).not.toBeOnTheScreen();
      expect(screen.queryByText("Walks every weekend")).not.toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "1 mutual friend" }),
      );
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/friends/profile/[username]/mutual-friends",
        params: { username: "anna" },
      });
    });

    it("shows a relationship button instead of friend actions", async () => {
      jest
        .mocked(sendFriendRequest)
        .mockResolvedValue(
          axiosResponse({ outcome: "REQUEST_SENT", requestId: 50 }),
        );
      await renderLoaded(stranger());

      expect(
        screen.queryByRole("button", { name: "Message" }),
      ).not.toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Add friend" }));

      await waitFor(() => expect(sendFriendRequest).toHaveBeenCalledWith(2));
      await waitFor(() => expect(getPublicProfile).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Add friend" }),
        ).toBeEnabled(),
      );
    });

    it("hides stats for a private profile and explains why", async () => {
      await renderLoaded(
        stranger({
          previewOnly: true,
          routesCount: null,
          distanceMeters: null,
          friendsCount: null,
        }),
      );

      expect(screen.getByText("This account is private")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Become friends to see their routes, stats and friends",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("routes")).not.toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Add friend" }),
      ).toBeOnTheScreen();
    });

    it("offers the short actions menu", async () => {
      await renderLoaded(stranger());

      await fireEvent.press(
        screen.getByRole("button", { name: "More actions for Anna Nowak" }),
      );

      expect(screen.getAllByRole("menuitem")).toHaveLength(2);
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("menuitem")).not.toBeOnTheScreen();
    });
  });
});
