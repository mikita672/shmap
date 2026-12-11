import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router, useScrollToTop, useSegments } from "expo-router";

import FriendsFeedScreen from "@/app/(tabs)/friends/index";
import { getFeed } from "@/lib/api/feed";
import { getIncomingRequestCount } from "@/lib/api/friend-requests";
import { getFriends } from "@/lib/api/friends";
import { getMe } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeFeedRoute,
  makeFriend,
  makeProfile,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import {
  isSpinnerShown,
  settleQueryClient,
} from "../../../components/friends/friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/feed");
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/users");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});

let queryClient = createTestQueryClient();

// Finish pending updates inside act, then drop the cache: static route map images keep a
// 30-minute gcTime timer, which would keep Jest running.
afterEach(async () => {
  await settleQueryClient(queryClient);
  queryClient.clear();
});

beforeEach(() => {
  jest.mocked(useSegments).mockReturnValue(["(tabs)", "friends"] as never);
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile({ id: 1 })));
  jest
    .mocked(getIncomingRequestCount)
    .mockResolvedValue(axiosResponse({ count: 0 }));
  jest
    .mocked(getFeed)
    .mockResolvedValue(axiosResponse({ routes: [], nextCursor: null }));
  jest
    .mocked(getFriends)
    .mockResolvedValue(axiosResponse([makeFriend({ user: anna })]));
});

function renderScreen() {
  queryClient = createTestQueryClient();
  return renderWithProviders(<FriendsFeedScreen />, { queryClient });
}

describe("app/(tabs)/friends/index (friends feed)", () => {
  it("opens the friends hub from the header button", async () => {
    await renderScreen();

    expect(screen.getByRole("heading", { name: "Friends" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Friends" }));

    expect(router.push).toHaveBeenCalledWith("/friends/hub");
  });

  it.each([
    [1, "Friends, 1 pending request"],
    [3, "Friends, 3 pending requests"],
  ])("labels the button with %i pending requests", async (count, label) => {
    jest
      .mocked(getIncomingRequestCount)
      .mockResolvedValue(axiosResponse({ count }));
    await renderScreen();

    expect(
      await screen.findByRole("button", { name: label }),
    ).toBeOnTheScreen();
    expect(screen.getByText(String(count))).toBeOnTheScreen();
  });

  it("lets the tab button scroll the feed to the top", async () => {
    await renderScreen();
    await screen.findByText("No routes yet");

    // The ref handed to useScrollToTop points at the rendered feed list.
    const [ref] = jest.mocked(useScrollToTop).mock.lastCall!;
    const list = (ref as { current: { scrollToOffset?: unknown } | null })
      .current;
    expect(typeof list?.scrollToOffset).toBe("function");
  });

  it("lists friends' routes and opens the author's profile", async () => {
    jest.mocked(getFeed).mockResolvedValue(
      axiosResponse({
        routes: [makeFeedRoute({ participants: [anna] })],
        nextCursor: null,
      }),
    );
    await renderScreen();

    expect(
      await screen.findByRole("button", { name: "Open route Old Town walk" }),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: /^Open .*'s profile$/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it("shows the feed error from the route list", async () => {
    jest.mocked(getFeed).mockRejectedValue(axiosError(500, {}));
    await renderScreen();

    expect(
      await screen.findByText("Request failed with status code 500"),
    ).toBeOnTheScreen();
  });

  describe("empty feed", () => {
    it("shows a spinner while friends load", async () => {
      jest.mocked(getFriends).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      // The route list shows its own spinner until the feed itself has loaded.
      await waitFor(() =>
        expect(queryClient.getQueryState(["feed"])?.status).toBe("success"),
      );
      expect(isSpinnerShown()).toBe(true);
      expect(screen.queryByText("No routes yet")).not.toBeOnTheScreen();
    });

    it("asks to add friends when you have none", async () => {
      jest.mocked(getFriends).mockResolvedValue(axiosResponse([]));
      await renderScreen();

      expect(
        await screen.findByText("Add friends to see their routes"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Tap the friends button above to find people you know.",
        ),
      ).toBeOnTheScreen();
    });

    it("says no routes yet when you have friends", async () => {
      await renderScreen();

      expect(await screen.findByText("No routes yet")).toBeOnTheScreen();
      expect(
        screen.getByText("Routes your friends take will show up here."),
      ).toBeOnTheScreen();
    });

    it("shows a friends load error and retries", async () => {
      jest
        .mocked(getFriends)
        .mockRejectedValueOnce(
          axiosError(500, { message: "Friends are down" }),
        );
      await renderScreen();

      expect(await screen.findByText("Friends are down")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(await screen.findByText("No routes yet")).toBeOnTheScreen();
    });

    it("uses a generic message for a friends error without text", async () => {
      jest.mocked(getFriends).mockRejectedValueOnce(undefined);
      await renderScreen();

      expect(
        await screen.findByText("Couldn't load your friends"),
      ).toBeOnTheScreen();
    });
  });
});
