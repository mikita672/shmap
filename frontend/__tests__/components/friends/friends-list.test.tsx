import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";

import {
  FriendsList,
  type FriendsListProps,
} from "@/components/friends/friends-list";
import { openDirectChat } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import type { ChatResponse, FriendResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeFriend,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import {
  deferred,
  getScrollView,
  isSpinnerShown,
  settleQueryClient,
} from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/chats");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const anna = makeFriend({
  user: makeUser({
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
  favorite: true,
});
const piotr = makeFriend({
  user: makeUser({
    id: 3,
    username: "piotr",
    firstName: "Piotr",
    lastName: "Zieliński",
  }),
});
const ola = makeFriend({
  user: makeUser({
    id: 4,
    username: "ola",
    firstName: "Ola",
    lastName: "Kowalczyk",
  }),
  muted: true,
});

function props(overrides: Partial<FriendsListProps> = {}): FriendsListProps {
  return {
    selectedIds: null,
    onStartSelect: jest.fn(),
    onToggle: jest.fn(),
    onLongPressFriend: jest.fn(),
    ...overrides,
  };
}

let queryClient = createTestQueryClient();

// Chat mutations and refetches can settle after the last assertion: finish them in act.
afterEach(() => settleQueryClient(queryClient));

async function renderLoaded(friends: FriendResponse[], listProps = props()) {
  jest.mocked(getFriends).mockResolvedValue(axiosResponse(friends));
  queryClient = createTestQueryClient();
  const view = await renderWithProviders(<FriendsList {...listProps} />, {
    queryClient,
  });
  await screen.findByPlaceholderText("Search friends");
  return { ...view, listProps };
}

describe("FriendsList", () => {
  it("shows a spinner while friends load", async () => {
    jest.mocked(getFriends).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<FriendsList {...props()} />);

    expect(isSpinnerShown()).toBe(true);
    expect(
      screen.queryByPlaceholderText("Search friends"),
    ).not.toBeOnTheScreen();
  });

  it("shows the error and retries", async () => {
    jest
      .mocked(getFriends)
      .mockRejectedValueOnce(axiosError(500, { message: "Server unavailable" }))
      .mockResolvedValueOnce(axiosResponse([piotr]));
    await renderWithProviders(<FriendsList {...props()} />);

    expect(await screen.findByText("Server unavailable")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Piotr Zieliński")).toBeOnTheScreen();
    expect(getFriends).toHaveBeenCalledTimes(2);
  });

  it("shows an empty note without friends", async () => {
    await renderLoaded([]);

    expect(screen.getByText("No friends yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Tap + to find people you know."),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Select" }),
    ).not.toBeOnTheScreen();
  });

  it("splits favorites from all friends and puts Select on all friends", async () => {
    const { listProps } = await renderLoaded([anna, piotr, ola]);

    expect(
      screen.getByRole("heading", { name: "Favorites" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "All friends · 3" }),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: "Select" })).toHaveLength(1);

    await fireEvent.press(screen.getByRole("button", { name: "Select" }));
    expect(listProps.onStartSelect).toHaveBeenCalledTimes(1);
  });

  it("puts Select on Favorites when every friend is a favorite", async () => {
    const { listProps } = await renderLoaded([anna]);

    expect(
      screen.queryByRole("heading", { name: /All friends/ }),
    ).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Select" }));
    expect(listProps.onStartSelect).toHaveBeenCalledTimes(1);
  });

  it("filters by name ignoring Polish diacritics, and by @username prefix", async () => {
    await renderLoaded([anna, piotr, ola]);
    const search = screen.getByPlaceholderText("Search friends");

    await fireEvent.changeText(search, "zielinski");
    expect(screen.getByText("Piotr Zieliński")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    // The count is the total number of friends, not the matches.
    expect(
      screen.getByRole("heading", { name: "All friends · 3" }),
    ).toBeOnTheScreen();

    await fireEvent.changeText(search, "@ol");
    expect(screen.getByText("Ola Kowalczyk")).toBeOnTheScreen();
    expect(screen.queryByText("Piotr Zieliński")).not.toBeOnTheScreen();
  });

  it("shows a no-results note when the search matches nobody", async () => {
    await renderLoaded([anna, piotr]);

    await fireEvent.changeText(
      screen.getByPlaceholderText("Search friends"),
      "xyz",
    );

    expect(screen.getByText("No friends found")).toBeOnTheScreen();
    expect(
      screen.getByText("Try another name or @username."),
    ).toBeOnTheScreen();
  });

  it("opens a profile on press and reports a long press", async () => {
    const { listProps } = await renderLoaded([piotr]);
    const row = screen.getByRole("button", { name: /^Piotr Zieliński/ });

    await fireEvent.press(row);
    await fireEvent(row, "longPress");

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "piotr" },
    });
    expect(listProps.onLongPressFriend).toHaveBeenCalledWith(3);
  });

  it("opens one chat at a time and disables only that friend's row", async () => {
    const pending = deferred<AxiosResponse<ChatResponse>>();
    jest.mocked(openDirectChat).mockReturnValue(pending.promise);
    await renderLoaded([piotr, ola]);

    await fireEvent.press(
      screen.getByRole("button", { name: "Message Piotr Zieliński" }),
    );
    expect(openDirectChat).toHaveBeenCalledWith(3);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Message Piotr Zieliński" }),
      ).toBeDisabled(),
    );
    const other = screen.getByRole("button", { name: "Message Ola Kowalczyk" });
    expect(other).toBeEnabled();

    await fireEvent.press(other);
    expect(openDirectChat).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(axiosResponse(makeChat({ id: 60 }))));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]",
        params: { chatId: "60" },
      }),
    );
  });

  it("opens the actions menu for a friend and closes it", async () => {
    await renderLoaded([ola]);

    await fireEvent.press(
      screen.getByRole("button", { name: "More actions for Ola Kowalczyk" }),
    );

    expect(
      screen.getByRole("menuitem", { name: "Unmute routes" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("menuitem", { name: "Add to favorites" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("menuitem")).not.toBeOnTheScreen();
  });

  it("shows checkboxes in select mode and toggles friends", async () => {
    const { listProps } = await renderLoaded(
      [anna, piotr],
      props({ selectedIds: new Set([3]) }),
    );

    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    expect(
      screen.getByRole("checkbox", { name: /Piotr Zieliński/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Anna Nowak/ }),
    ).not.toBeChecked();
    expect(
      screen.queryByRole("button", { name: "Select" }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
    expect(listProps.onToggle).toHaveBeenCalledWith(2);
  });

  it("refetches friends on pull to refresh", async () => {
    await renderLoaded([piotr]);
    jest.mocked(getFriends).mockResolvedValue(axiosResponse([piotr, ola]));

    await userEvent.setup().pullToRefresh(getScrollView());

    expect(await screen.findByText("Ola Kowalczyk")).toBeOnTheScreen();
    await waitFor(() =>
      expect(getScrollView().props.refreshControl.props.refreshing).toBe(false),
    );
  });
});
