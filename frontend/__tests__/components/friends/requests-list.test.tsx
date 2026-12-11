import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";

import { RequestsList } from "@/components/friends/requests-list";
import { getFriendActivity } from "@/lib/api/friend-activity";
import {
  getIncomingRequests,
  getSentRequests,
} from "@/lib/api/friend-requests";
import type {
  FriendActivityResponse,
  FriendRequestResponse,
} from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeFriendActivity,
  makeFriendRequest,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { getScrollView, isSpinnerShown } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friend-activity");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const DAY = 24 * 60 * 60 * 1000;

const incoming = makeFriendRequest({
  id: 10,
  user: makeUser({
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
  mutualFriendsCount: 2,
});
const sent = makeFriendRequest({
  id: 11,
  user: makeUser({
    id: 3,
    username: "piotr",
    firstName: "Piotr",
    lastName: "Zieliński",
  }),
});

function activity(overrides: Partial<FriendActivityResponse> = {}) {
  return makeFriendActivity({
    id: 20,
    type: "REQUEST_ACCEPTED",
    user: makeUser({
      id: 4,
      username: "ola",
      firstName: "Ola",
      lastName: "Kowalczyk",
    }),
    createdAt: new Date(Date.now() - 2 * DAY - 1000).toISOString(),
    ...overrides,
  });
}

function mockLists(
  lists: {
    incoming?: FriendRequestResponse[];
    sent?: FriendRequestResponse[];
    activity?: FriendActivityResponse[];
  } = {},
) {
  jest
    .mocked(getIncomingRequests)
    .mockResolvedValue(axiosResponse(lists.incoming ?? []));
  jest
    .mocked(getSentRequests)
    .mockResolvedValue(axiosResponse(lists.sent ?? []));
  jest
    .mocked(getFriendActivity)
    .mockResolvedValue(axiosResponse(lists.activity ?? []));
}

describe("RequestsList", () => {
  it("shows a spinner until every list has loaded", async () => {
    mockLists();
    jest.mocked(getFriendActivity).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderWithProviders(<RequestsList />);
    await waitFor(() =>
      expect(
        queryClient.getQueryState(["friend-requests", "sent"])?.status,
      ).toBe("success"),
    );

    expect(isSpinnerShown()).toBe(true);
    expect(screen.queryByText("No requests yet")).not.toBeOnTheScreen();
  });

  it("shows an empty note when there is nothing", async () => {
    mockLists();
    await renderWithProviders(<RequestsList />);

    expect(await screen.findByText("No requests yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Friend requests you get and send will show up here."),
    ).toBeOnTheScreen();
  });

  it("shows incoming, sent and activity sections", async () => {
    mockLists({
      incoming: [incoming],
      sent: [sent],
      activity: [
        activity(),
        activity({
          id: 21,
          type: "NEW_FRIENDSHIP",
          user: makeUser({
            id: 5,
            username: "ewa",
            firstName: "Ewa",
            lastName: "Mazur",
          }),
        }),
      ],
    });
    await renderWithProviders(<RequestsList />);

    expect(
      await screen.findByRole("heading", { name: "Incoming · 1" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("heading", { name: "Sent · 1" })).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Recent activity" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Accept Anna Nowak" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Cancel request to Piotr Zieliński" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/accepted your request/)).toBeOnTheScreen();
    expect(screen.getByText(/is now your friend/)).toBeOnTheScreen();
    expect(screen.getAllByText("2d")).toHaveLength(2);
  });

  it("hides empty sections", async () => {
    mockLists({ sent: [sent] });
    await renderWithProviders(<RequestsList />);

    expect(
      await screen.findByRole("heading", { name: "Sent · 1" }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("heading", { name: /Incoming/ }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("heading", { name: "Recent activity" }),
    ).not.toBeOnTheScreen();
  });

  it("opens the profile of an activity item", async () => {
    mockLists({ activity: [activity()] });
    await renderWithProviders(<RequestsList />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /Ola Kowalczyk/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "ola" },
    });
  });

  it.each([
    ["incoming", getIncomingRequests, "Incoming failed"],
    ["sent", getSentRequests, "Sent failed"],
    ["activity", getFriendActivity, "Activity failed"],
  ] as const)(
    "shows the %s error and retries every list",
    async (_name, failing, message) => {
      mockLists();
      jest.mocked(failing).mockRejectedValueOnce(axiosError(500, { message }));
      await renderWithProviders(<RequestsList />);

      expect(await screen.findByText(message)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(await screen.findByText("No requests yet")).toBeOnTheScreen();
      expect(failing).toHaveBeenCalledTimes(2);
    },
  );

  it("uses a generic message when an error has no text", async () => {
    mockLists();
    jest.mocked(getSentRequests).mockRejectedValueOnce(undefined);
    await renderWithProviders(<RequestsList />);

    expect(
      await screen.findByText("Couldn't load your requests"),
    ).toBeOnTheScreen();
  });

  it("refetches requests and activity on pull to refresh", async () => {
    mockLists({ incoming: [incoming] });
    await renderWithProviders(<RequestsList />);
    await screen.findByRole("heading", { name: "Incoming · 1" });
    mockLists({ incoming: [incoming], sent: [sent], activity: [activity()] });

    await userEvent.setup().pullToRefresh(getScrollView());

    expect(
      await screen.findByRole("heading", { name: "Sent · 1" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Recent activity" }),
    ).toBeOnTheScreen();
    await waitFor(() =>
      expect(getScrollView().props.refreshControl.props.refreshing).toBe(false),
    );
  });
});
