import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import { ChatsList } from "@/components/chats/chats-list";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";
import { getChats, getUnreadChatCount } from "@/lib/api/chats";
import { getMe } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeDirectChatSummary,
  makeGroupChatSummary,
  makePlaceMessage,
  makeProfile,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  hostsWithClass,
  imageUris,
  isRefreshing,
  isSpinnerShown,
  pullToRefresh,
} from "./chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/users");
// ChatsList passes a new `refetchAll` function on every render. The app relies on the React
// Compiler (app.json experiments.reactCompiler) to memoize it, but babel-jest does not enable
// the compiler, so with the real hook every re-render in a test would refetch again (an endless
// fetch loop on errors). The hook itself is tested on its own; here we record its callback
// and call it to simulate the screen regaining focus.
jest.mock("@/hooks/useRefreshOnFocus", () => ({
  useRefreshOnFocus: jest.fn(),
}));

const me = makeProfile({ id: 1 });
const anna = makeUser({ id: 2, avatarUrl: "https://cdn.shmap.test/anna.jpg" });
const ola = makeUser({
  id: 3,
  username: "ola",
  firstName: "Ola",
  lastName: "Wiśniewska",
});

const direct = makeDirectChatSummary({
  id: 50,
  otherUser: anna,
  unreadCount: 2,
  lastMessage: makeTextMessage({
    sender: anna,
    text: "See you at 6",
    createdAt: "2026-01-15T09:30:00",
  }),
});
const group = makeGroupChatSummary({
  id: 51,
  name: "Weekend crew",
  lastMessage: makePlaceMessage({
    sender: ola,
    createdAt: "2026-01-14T18:00:00",
  }),
});
const quiet = makeGroupChatSummary({
  id: 52,
  name: "Book club",
  lastMessage: null,
});
const mine = makeDirectChatSummary({
  id: 53,
  otherUser: ola,
  lastMessage: makeTextMessage({
    sender: makeUser({ id: 1 }),
    text: "Thanks!",
    createdAt: "2026-01-15T08:00:00",
  }),
});

beforeEach(() => {
  jest.useFakeTimers({
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
  jest.setSystemTime(new Date("2026-01-15T12:00:00"));
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  jest
    .mocked(getUnreadChatCount)
    .mockResolvedValue(axiosResponse({ count: 2 }));
  jest
    .mocked(getChats)
    .mockResolvedValue(axiosResponse([direct, group, quiet, mine]));
});

afterEach(() => {
  jest.useRealTimers();
});

describe("ChatsList", () => {
  it("shows a spinner while the chats load", async () => {
    jest.mocked(getChats).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<ChatsList searchQuery="" />);

    expect(isSpinnerShown()).toBe(true);
    expect(screen.queryByText("No chats yet")).not.toBeOnTheScreen();
  });

  it("lists the chats with previews, times, avatars and unread counts", async () => {
    await renderWithProviders(<ChatsList searchQuery="" />);

    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("See you at 6")).toBeOnTheScreen();
    expect(screen.getByText("09:30")).toBeOnTheScreen();
    expect(screen.getByLabelText("2 unread messages")).toBeOnTheScreen();

    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.getByText("Ola: 📍 Palace of Culture")).toBeOnTheScreen();
    expect(screen.getByText("Yesterday")).toBeOnTheScreen();

    expect(screen.getByText("Book club")).toBeOnTheScreen();
    expect(screen.getByText("No messages yet")).toBeOnTheScreen();

    await waitFor(() =>
      expect(screen.getByText("You: Thanks!")).toBeOnTheScreen(),
    );
    expect(screen.getByText("08:00")).toBeOnTheScreen();

    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);
    // Every row but the last has a divider under it.
    expect(hostsWithClass("bg-chat-list-divider")).toHaveLength(3);
    expect(isSpinnerShown()).toBe(false);
  });

  it("opens a chat on press", async () => {
    await renderWithProviders(<ChatsList searchQuery="" />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /Weekend crew/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]",
      params: { chatId: "51" },
    });
  });

  it("filters the chats by the search query", async () => {
    await renderWithProviders(<ChatsList searchQuery="weekend" />);

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(hostsWithClass("bg-chat-list-divider")).toHaveLength(0);
  });

  it("says so when no chat matches the search", async () => {
    await renderWithProviders(<ChatsList searchQuery="zzz" />);

    expect(await screen.findByText("No chats found")).toBeOnTheScreen();
  });

  it("shows the empty state and starts a new group", async () => {
    jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
    await renderWithProviders(<ChatsList searchQuery="" />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /New group/ }),
    );

    expect(screen.getByText("No chats yet")).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledWith("/new-group");
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getChats)
      .mockRejectedValueOnce(axiosError(500, { message: "Server is down" }));
    await renderWithProviders(<ChatsList searchQuery="" />);

    expect(await screen.findByText("Server is down")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
    expect(getChats).toHaveBeenCalledTimes(2);
  });

  it("refreshes chats and the unread total on pull to refresh", async () => {
    await renderWithProviders(<ChatsList searchQuery="" />);
    await screen.findByText("Anna Nowak");
    await waitFor(() => expect(getUnreadChatCount).toHaveBeenCalledTimes(1));
    const chatsCalls = jest.mocked(getChats).mock.calls.length;

    let resolveChats: () => void = () => {};
    jest.mocked(getChats).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveChats = () => resolve(axiosResponse([direct]));
        }) as ReturnType<typeof getChats>,
    );
    await pullToRefresh();
    expect(isRefreshing()).toBe(true);
    await act(async () => resolveChats());

    await waitFor(() => expect(isRefreshing()).toBe(false));
    expect(getChats).toHaveBeenCalledTimes(chatsCalls + 1);
    expect(getUnreadChatCount).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Weekend crew")).not.toBeOnTheScreen();
  });

  it("refreshes chats and the unread total when the screen regains focus", async () => {
    await renderWithProviders(<ChatsList searchQuery="" />);
    await screen.findByText("Anna Nowak");
    await waitFor(() => expect(getUnreadChatCount).toHaveBeenCalledTimes(1));
    jest.mocked(getChats).mockResolvedValue(axiosResponse([group]));

    const onFocus = jest.mocked(useRefreshOnFocus).mock.lastCall![0];
    await act(async () => {
      await onFocus();
    });

    expect(getChats).toHaveBeenCalledTimes(2);
    expect(getUnreadChatCount).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen(),
    );
    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
  });
});
