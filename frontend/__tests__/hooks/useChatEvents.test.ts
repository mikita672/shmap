import { act } from "@testing-library/react-native";
import {
  useMutation,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import type { EventSourceMessage } from "eventsource-parser";
import { AppState, type AppStateStatus } from "react-native";

import { useChatEvents } from "@/hooks/useChatEvents";
import { routeEditMutationKey } from "@/hooks/useRouteMutations";
import { refreshAccessToken } from "@/lib/api/client";
import {
  EventStreamError,
  readEventStream,
  type ReadEventStreamOptions,
} from "@/lib/api/events";
import { getAccessToken } from "@/lib/api/session-tokens";
import { setOpenChatId } from "@/lib/open-chat";
import type {
  ChatMessageResponse,
  ChatResponse,
  ChatSummaryResponse,
  RouteResponse,
} from "@/lib/types/api";
import {
  makeChat,
  makeDirectChatSummary,
  makeProfile,
  makeRoute,
  makeRouteMessage,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

// The stream itself (expo/fetch + parser) is tested with lib/api/events; here each
// connection is a fake that the test feeds with events and ends or breaks on purpose.
jest.mock("@/lib/api/events", () => ({
  ...jest.requireActual<object>("@/lib/api/events"),
  readEventStream: jest.fn(),
}));
jest.mock("@/lib/api/client", () => ({
  ...jest.requireActual<object>("@/lib/api/client"),
  refreshAccessToken: jest.fn(),
}));
jest.mock("@/lib/api/session-tokens", () => ({
  ...jest.requireActual<object>("@/lib/api/session-tokens"),
  getAccessToken: jest.fn(),
}));

interface FakeStream extends ReadEventStreamOptions {
  signal: AbortSignal;
  /** The server closes the stream. */
  end: () => void;
  /** The connection breaks. */
  fail: (error: unknown) => void;
}

let streams: FakeStream[] = [];
let appStateListener: ((status: AppStateStatus) => void) | null = null;
const removeAppStateListener = jest.fn();
const realCurrentState = Object.getOwnPropertyDescriptor(
  AppState,
  "currentState",
)!;

function setCurrentAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, "currentState", {
    value: state,
    configurable: true,
  });
}

function lastStream() {
  return streams[streams.length - 1];
}

async function flush() {
  // Lets awaited token reads and stream promises settle.
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
}

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function emit(event: string, data: unknown) {
  await act(() => {
    lastStream().onEvent({
      event,
      data: typeof data === "string" ? data : JSON.stringify(data),
    } as EventSourceMessage);
  });
}

async function changeAppState(status: AppStateStatus) {
  await act(() => {
    appStateListener?.(status);
  });
  await flush();
}

function isInvalidated(queryClient: QueryClient, key: unknown[]) {
  return queryClient.getQueryState(key)?.isInvalidated ?? false;
}

type Options = { queryClient?: QueryClient; isAuthenticated?: boolean };

async function renderEvents({
  queryClient = createTestQueryClient(),
  isAuthenticated = true,
}: Options = {}) {
  const view = await renderHookWithProviders(() => useChatEvents(), {
    queryClient,
    auth: { isAuthenticated },
  });
  await flush();
  return { ...view, queryClient };
}

beforeEach(() => {
  jest.useFakeTimers();
  streams = [];
  appStateListener = null;
  setCurrentAppState("active");
  jest
    .mocked(AppState.addEventListener)
    .mockImplementation((_type, listener) => {
      appStateListener = listener as (status: AppStateStatus) => void;
      return { remove: removeAppStateListener };
    });
  jest.mocked(getAccessToken).mockResolvedValue("token-1");
  jest.mocked(refreshAccessToken).mockResolvedValue("token-2");
  jest.mocked(readEventStream).mockImplementation(
    (options) =>
      new Promise<void>((resolve, reject) => {
        // Like the real reader, an aborted stream ends quietly.
        options.signal!.addEventListener("abort", () => resolve());
        streams.push({
          ...options,
          signal: options.signal!,
          end: resolve,
          fail: reject,
        });
      }),
  );
});

afterEach(() => {
  setOpenChatId(null);
  Object.defineProperty(AppState, "currentState", realCurrentState);
  jest.useRealTimers();
});

describe("useChatEvents connection", () => {
  it("does not connect while signed out", async () => {
    await renderEvents({ isAuthenticated: false });

    expect(readEventStream).not.toHaveBeenCalled();
    expect(AppState.addEventListener).not.toHaveBeenCalled();
  });

  it("connects with the stored access token while the app is active", async () => {
    await renderEvents();

    expect(readEventStream).toHaveBeenCalledTimes(1);
    expect(lastStream().token).toBe("token-1");
    expect(lastStream().signal.aborted).toBe(false);
  });

  it("does not connect without a stored token", async () => {
    jest.mocked(getAccessToken).mockResolvedValue(null);

    await renderEvents();
    await advance(60_000);

    expect(readEventStream).not.toHaveBeenCalled();
  });

  it("waits for the app to become active before connecting", async () => {
    setCurrentAppState("background");
    await renderEvents();
    expect(readEventStream).not.toHaveBeenCalled();

    await changeAppState("active");

    expect(readEventStream).toHaveBeenCalledTimes(1);
  });

  it("disconnects in the background and reconnects when active again", async () => {
    await renderEvents();
    const first = lastStream();

    await changeAppState("background");
    expect(first.signal.aborted).toBe(true);
    await advance(60_000);
    expect(readEventStream).toHaveBeenCalledTimes(1);

    await changeAppState("active");
    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("replaces a stream that is still open when the app reports active again", async () => {
    await renderEvents();
    const first = lastStream();

    await changeAppState("active");

    expect(first.signal.aborted).toBe(true);
    expect(readEventStream).toHaveBeenCalledTimes(2);
    // Less than the 45 s silence limit of the new stream.
    await advance(40_000);
    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("drops a connection attempt that was replaced while reading the token", async () => {
    let giveToken!: (token: string) => void;
    jest
      .mocked(getAccessToken)
      .mockReturnValueOnce(new Promise((resolve) => (giveToken = resolve)))
      .mockResolvedValue("token-1");
    await renderEvents();

    await changeAppState("active");
    expect(readEventStream).toHaveBeenCalledTimes(1);
    await act(async () => giveToken("stale"));
    await flush();

    expect(readEventStream).toHaveBeenCalledTimes(1);
    expect(lastStream().token).toBe("token-1");
  });

  it("closes the stream and stops listening on unmount", async () => {
    const { unmount } = await renderEvents();
    const stream = lastStream();

    await unmount();
    await advance(60_000);

    expect(stream.signal.aborted).toBe(true);
    expect(removeAppStateListener).toHaveBeenCalledTimes(1);
    expect(readEventStream).toHaveBeenCalledTimes(1);
  });

  it("closes the stream when the user signs out", async () => {
    const queryClient = createTestQueryClient();
    const view = await renderHookWithProviders(() => useChatEvents(), {
      queryClient,
    });
    await flush();
    const stream = lastStream();

    await view.rerender({});
    expect(stream.signal.aborted).toBe(false);
    await view.unmount();
    await renderEvents({ queryClient, isAuthenticated: false });

    expect(stream.signal.aborted).toBe(true);
    expect(readEventStream).toHaveBeenCalledTimes(1);
  });
});

describe("useChatEvents reconnects", () => {
  it("reconnects with a doubling delay capped at 30 s when the server closes the stream", async () => {
    await renderEvents();
    const delays = [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000];

    for (const [index, delay] of delays.entries()) {
      await act(() => lastStream().end());
      await advance(delay - 1);
      expect(readEventStream).toHaveBeenCalledTimes(index + 1);
      await advance(1);
      expect(readEventStream).toHaveBeenCalledTimes(index + 2);
    }
  });

  it("resets the delay once the server says the stream is ready", async () => {
    await renderEvents();
    await act(() => lastStream().end());
    await advance(1000);
    await act(() => lastStream().end());
    await advance(2000);
    expect(readEventStream).toHaveBeenCalledTimes(3);

    await emit("ready", "");
    await act(() => lastStream().end());
    await advance(1000);

    expect(readEventStream).toHaveBeenCalledTimes(4);
  });

  it("retries with backoff after a network error", async () => {
    await renderEvents();

    await act(() => lastStream().fail(new TypeError("Network request failed")));
    await advance(999);
    expect(readEventStream).toHaveBeenCalledTimes(1);
    await advance(1);

    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("connects at once when the app reports active while a retry is waiting", async () => {
    await renderEvents();
    await act(() => lastStream().end());
    await flush();

    await changeAppState("active");
    expect(readEventStream).toHaveBeenCalledTimes(2);
    await advance(1000);

    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("cancels a waiting retry when the app goes to the background", async () => {
    await renderEvents();
    await act(() => lastStream().end());
    await flush();

    await changeAppState("background");
    await advance(60_000);

    expect(readEventStream).toHaveBeenCalledTimes(1);
  });

  it("resets the delay when the app comes back", async () => {
    await renderEvents();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await act(() => lastStream().fail(new EventStreamError(503)));
      await advance(30_000);
    }
    await changeAppState("background");
    await changeAppState("active");

    await act(() => lastStream().fail(new EventStreamError(503)));
    await advance(1000);

    expect(readEventStream).toHaveBeenCalledTimes(6);
  });

  it("does not retry when the app went to the background while the stream failed", async () => {
    await renderEvents();
    const stream = lastStream();
    await changeAppState("background");

    await act(() => stream.fail(new EventStreamError(503)));
    await advance(60_000);

    expect(readEventStream).toHaveBeenCalledTimes(1);
  });

  it("does not retry a stream it aborted itself", async () => {
    jest.mocked(readEventStream).mockImplementation(
      (options) =>
        new Promise<void>((_resolve, reject) => {
          // fetch rejects with an AbortError when aborted before the response arrives.
          options.signal!.addEventListener("abort", () =>
            reject(new Error("Aborted")),
          );
          streams.push({
            ...options,
            signal: options.signal!,
            end: () => {},
            fail: reject,
          });
        }),
    );
    await renderEvents();

    await changeAppState("active");
    // Less than the 45 s silence limit of the new stream.
    await advance(40_000);

    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("drops a silent stream after 45 s and reconnects", async () => {
    await renderEvents();
    const stream = lastStream();

    await advance(44_999);
    expect(stream.signal.aborted).toBe(false);
    await advance(1);
    expect(stream.signal.aborted).toBe(true);

    await advance(1000);
    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("retries when the dropped silent stream rejects instead of ending", async () => {
    jest.mocked(readEventStream).mockImplementation(
      (options) =>
        new Promise<void>((_resolve, reject) => {
          options.signal!.addEventListener("abort", () =>
            reject(new Error("Aborted")),
          );
          streams.push({
            ...options,
            signal: options.signal!,
            end: () => {},
            fail: reject,
          });
        }),
    );
    await renderEvents();

    await advance(45_000);
    await advance(1000);

    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it.each([
    { name: "events", keepAlive: () => emit("chat.unknown", "{}") },
    {
      name: "heartbeat comments",
      keepAlive: () => act(() => lastStream().onComment?.("ping")),
    },
  ])("keeps a stream alive while $name arrive", async ({ keepAlive }) => {
    await renderEvents();
    const stream = lastStream();

    await advance(40_000);
    await keepAlive();
    await advance(40_000);

    expect(stream.signal.aborted).toBe(false);
    expect(readEventStream).toHaveBeenCalledTimes(1);
  });
});

describe("useChatEvents expired tokens", () => {
  it("does not reconnect when the app went to the background during the token refresh", async () => {
    let finishRefresh!: (token: string) => void;
    jest
      .mocked(refreshAccessToken)
      .mockReturnValue(new Promise((resolve) => (finishRefresh = resolve)));
    await renderEvents();
    await act(() => lastStream().fail(new EventStreamError(401)));
    await flush();
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);

    await changeAppState("background");
    await act(async () => finishRefresh("token-2"));
    await advance(60_000);

    expect(readEventStream).toHaveBeenCalledTimes(1);
  });

  it("reconnects once, at once, when a refresh finishes while a newer stream waits to retry", async () => {
    let finishRefresh!: (token: string) => void;
    jest
      .mocked(refreshAccessToken)
      .mockReturnValue(new Promise((resolve) => (finishRefresh = resolve)));
    await renderEvents();
    await act(() => lastStream().fail(new EventStreamError(401)));
    await flush();
    // A newer stream opens and closes while the refresh is still running.
    await changeAppState("active");
    await act(() => lastStream().end());
    await flush();
    expect(readEventStream).toHaveBeenCalledTimes(2);

    await act(async () => finishRefresh("token-2"));
    await advance(0);
    expect(readEventStream).toHaveBeenCalledTimes(3);
    await advance(1000);

    expect(readEventStream).toHaveBeenCalledTimes(3);
  });

  it("reconnects at once with a token that was refreshed elsewhere", async () => {
    jest
      .mocked(getAccessToken)
      .mockResolvedValueOnce("old-token")
      .mockResolvedValue("new-token");
    await renderEvents();

    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(0);

    expect(refreshAccessToken).not.toHaveBeenCalled();
    expect(readEventStream).toHaveBeenCalledTimes(2);
    expect(lastStream().token).toBe("new-token");
  });

  it("refreshes the token once and reconnects at once", async () => {
    await renderEvents();
    jest.mocked(getAccessToken).mockResolvedValue("token-1");

    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(0);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(readEventStream).toHaveBeenCalledTimes(2);
  });

  it("falls back to backoff when the stream still says 401 after a refresh", async () => {
    await renderEvents();
    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(0);

    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(999);
    expect(readEventStream).toHaveBeenCalledTimes(2);
    await advance(1);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(readEventStream).toHaveBeenCalledTimes(3);
  });

  it("refreshes again after a successful connection", async () => {
    await renderEvents();
    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(0);
    await emit("ready", "");

    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(0);

    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(readEventStream).toHaveBeenCalledTimes(3);
  });

  it("refreshes when no token is stored any more", async () => {
    jest
      .mocked(getAccessToken)
      .mockResolvedValueOnce("token-1")
      .mockResolvedValue(null);
    await renderEvents();

    await act(() => lastStream().fail(new EventStreamError(401)));
    await flush();

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it("backs off when the refresh fails", async () => {
    jest
      .mocked(refreshAccessToken)
      .mockRejectedValue(new Error("No refresh token available"));
    await renderEvents();

    await act(() => lastStream().fail(new EventStreamError(401)));
    await advance(999);
    expect(readEventStream).toHaveBeenCalledTimes(1);
    await advance(1);

    expect(readEventStream).toHaveBeenCalledTimes(2);
  });
});

describe("useChatEvents events", () => {
  const ME = makeProfile({ id: 1 });

  function seededClient() {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["users", "me"], ME);
    queryClient.setQueryData<ChatSummaryResponse[]>(
      ["chats"],
      [
        makeDirectChatSummary({ id: 60, unreadCount: 0 }),
        makeDirectChatSummary({
          id: 50,
          unreadCount: 1,
          lastMessage: makeTextMessage({ id: 100 }),
        }),
      ],
    );
    queryClient.setQueryData(["chats", "unread", "count"], 1);
    queryClient.setQueryData(
      ["chats", 50],
      makeChat({ id: 50, lastReadMessageId: 90 }),
    );
    queryClient.setQueryData<
      InfiniteData<ChatMessageResponse[], number | null>
    >(["chats", 50, "messages"], {
      pages: [
        [
          makeTextMessage({ id: 100 }),
          makeRouteMessage({ id: 99, route: { id: 300, name: "Old name" } }),
        ],
      ],
      pageParams: [null],
    });
    queryClient.setQueryData(["chats", 50, "routes"], []);
    queryClient.setQueryData(
      ["routes", 300],
      makeRoute({ id: 300, chatId: 50, name: "Old Town walk" }),
    );
    queryClient.setQueryData(["routes", 300, "suggestions"], null);
    return queryClient;
  }

  function chatList(queryClient: QueryClient) {
    return queryClient.getQueryData<ChatSummaryResponse[]>(["chats"])!;
  }

  function messagesOf(queryClient: QueryClient) {
    return queryClient.getQueryData<InfiniteData<ChatMessageResponse[]>>([
      "chats",
      50,
      "messages",
    ])!.pages[0];
  }

  it("marks chats and routes stale when the stream is ready, to catch up on missed events", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });

    await emit("ready", "");

    expect(isInvalidated(queryClient, ["chats"])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", 50, "messages"])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300])).toBe(true);
    expect(isInvalidated(queryClient, ["users", "me"])).toBe(false);
  });

  it("adds someone else's message to the chat and counts it as unread", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });
    const message = makeTextMessage({ id: 101, sender: makeUser({ id: 2 }) });

    await emit("chat.message", { chatId: 50, message });

    expect(messagesOf(queryClient)[0]).toEqual(message);
    expect(chatList(queryClient)[0]).toEqual(
      expect.objectContaining({ id: 50, lastMessage: message, unreadCount: 2 }),
    );
    expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(2);
  });

  it("does not count my own message from another device as unread", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });
    const message = makeTextMessage({ id: 101, sender: makeUser({ id: 1 }) });

    await emit("chat.message", { chatId: 50, message });

    expect(chatList(queryClient)[0]).toEqual(
      expect.objectContaining({ id: 50, unreadCount: 1 }),
    );
    expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(1);
  });

  it("does not count a message in the chat that is open as unread", async () => {
    setOpenChatId(50);
    const { queryClient } = await renderEvents({ queryClient: seededClient() });
    const message = makeTextMessage({ id: 101, sender: makeUser({ id: 2 }) });

    await emit("chat.message", { chatId: 50, message });

    expect(messagesOf(queryClient)[0]).toEqual(message);
    expect(chatList(queryClient)[0]).toEqual(
      expect.objectContaining({ id: 50, unreadCount: 1 }),
    );
  });

  it("counts messages as unread before my profile has loaded", async () => {
    const queryClient = seededClient();
    queryClient.removeQueries({ queryKey: ["users", "me"] });
    await renderEvents({ queryClient });

    await emit("chat.message", {
      chatId: 50,
      message: makeTextMessage({ id: 101, sender: makeUser({ id: 1 }) }),
    });

    expect(chatList(queryClient)[0]).toEqual(
      expect.objectContaining({ id: 50, unreadCount: 2 }),
    );
  });

  it("applies a read receipt to the chat, its read position and the total", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });

    await emit("chat.read", {
      chatId: 50,
      lastReadMessageId: 100,
      unreadCount: 0,
      totalUnreadCount: 0,
    });

    expect(
      chatList(queryClient).find((chat) => chat.id === 50)?.unreadCount,
    ).toBe(0);
    expect(
      queryClient.getQueryData<ChatResponse>(["chats", 50])?.lastReadMessageId,
    ).toBe(100);
    expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(0);
  });

  it("reloads the chat, the list, routes and the unread total when a chat changes", async () => {
    const queryClient = seededClient();
    queryClient.setQueryData(["chats", 60], makeChat({ id: 60 }));
    await renderEvents({ queryClient });

    await emit("chat.changed", { chatId: 50 });

    expect(isInvalidated(queryClient, ["chats"])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", 50])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", "unread", "count"])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", 60])).toBe(false);
    expect(isInvalidated(queryClient, ["chats", 50, "messages"])).toBe(false);
  });

  it("reloads a changed route, its suggestions and the chat's routes", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });

    await emit("route.changed", { chatId: 50, routeId: 300 });

    expect(isInvalidated(queryClient, ["chats", 50, "routes"])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300, "suggestions"])).toBe(
      true,
    );
    expect(isInvalidated(queryClient, ["routes", 300])).toBe(true);
  });

  it("keeps the route as edited while this user's own edits are still queued", async () => {
    const queryClient = seededClient();
    const editor = await renderHookWithProviders(
      () =>
        useMutation({
          mutationKey: routeEditMutationKey(300),
          mutationFn: () => new Promise<RouteResponse>(() => {}),
        }),
      { queryClient },
    );
    await act(() => {
      editor.result.current.mutate();
    });
    await renderEvents({ queryClient });

    await emit("route.changed", { chatId: 50, routeId: 300 });

    expect(isInvalidated(queryClient, ["chats", 50, "routes"])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300])).toBe(false);
  });

  it("marks route cards of a deleted route and reloads the route", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });

    await emit("route.deleted", { chatId: 50, routeId: 300 });

    const card = messagesOf(queryClient).find((message) => message.id === 99);
    expect(card).toEqual(
      expect.objectContaining({ route: { id: null, name: "Old Town walk" } }),
    );
    expect(isInvalidated(queryClient, ["chats", 50, "routes"])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300])).toBe(true);
    expect(isInvalidated(queryClient, ["routes", 300, "suggestions"])).toBe(
      false,
    );
  });

  it.each([
    "chat.message",
    "chat.read",
    "chat.changed",
    "route.changed",
    "route.deleted",
  ])("ignores a malformed %s event and keeps listening", async (event) => {
    const queryClient = seededClient();
    const before = JSON.stringify(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    );
    await renderEvents({ queryClient });

    await emit(event, "{not json");

    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((query) => query.state.data),
      ),
    ).toBe(before);
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .some((query) => query.state.isInvalidated),
    ).toBe(false);
    expect(lastStream().signal.aborted).toBe(false);
  });

  it("ignores events it does not know", async () => {
    const { queryClient } = await renderEvents({ queryClient: seededClient() });

    await emit("friend.changed", { userId: 2 });

    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .some((query) => query.state.isInvalidated),
    ).toBe(false);
  });
});
