import { act, waitFor } from "@testing-library/react-native";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { useMarkChatRead, useMarkReadWhileOpen } from "@/hooks/useMarkChatRead";
import { getChat, getChatMessages, markChatRead } from "@/lib/api/chats";
import type {
  ChatMessageResponse,
  ChatResponse,
  ChatSummaryResponse,
} from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeDirectChatSummary,
  makeTextMessage,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");

const CHAT_ID = 50;

function seedLists(queryClient: QueryClient, { unread = 3, total = 5 } = {}) {
  queryClient.setQueryData<ChatSummaryResponse[]>(
    ["chats"],
    [
      makeDirectChatSummary({ id: CHAT_ID, unreadCount: unread }),
      makeDirectChatSummary({ id: 60, unreadCount: 2 }),
    ],
  );
  queryClient.setQueryData(["chats", "unread", "count"], total);
  queryClient.setQueryData(
    ["chats", CHAT_ID],
    makeChat({ id: CHAT_ID, lastReadMessageId: 5 }),
  );
}

function unreadOf(queryClient: QueryClient, chatId: number) {
  return queryClient
    .getQueryData<ChatSummaryResponse[]>(["chats"])
    ?.find((chat) => chat.id === chatId)?.unreadCount;
}

function lastReadOf(queryClient: QueryClient) {
  return queryClient.getQueryData<ChatResponse>(["chats", CHAT_ID])
    ?.lastReadMessageId;
}

function isInvalidated(queryClient: QueryClient, key: unknown[]) {
  return queryClient.getQueryState(key)?.isInvalidated ?? false;
}

describe("useMarkChatRead", () => {
  it("clears the chat's unread count, lowers the total and moves the read position at once", async () => {
    const queryClient = createTestQueryClient();
    seedLists(queryClient);
    jest.mocked(markChatRead).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHookWithProviders(
      () => useMarkChatRead(CHAT_ID),
      { queryClient },
    );

    await act(() => {
      result.current.mutate(9);
    });

    await waitFor(() => expect(unreadOf(queryClient, CHAT_ID)).toBe(0));
    expect(markChatRead).toHaveBeenCalledWith(CHAT_ID, 9);
    expect(unreadOf(queryClient, 60)).toBe(2);
    expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(2);
    expect(lastReadOf(queryClient)).toBe(9);
  });

  it("cancels list fetches that could overwrite the optimistic counts", async () => {
    const queryClient = createTestQueryClient();
    seedLists(queryClient);
    jest.mocked(markChatRead).mockResolvedValue(axiosResponse(undefined));
    const cancel = jest.spyOn(queryClient, "cancelQueries");
    const { result } = await renderHookWithProviders(
      () => useMarkChatRead(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.mutateAsync(9));

    expect(cancel).toHaveBeenCalledWith({ queryKey: ["chats"], exact: true });
    expect(cancel).toHaveBeenCalledWith({
      queryKey: ["chats", "unread", "count"],
      exact: true,
    });
    expect(isInvalidated(queryClient, ["chats"])).toBe(false);
  });

  it("reloads the lists and the chat when the server rejects the read", async () => {
    const queryClient = createTestQueryClient();
    seedLists(queryClient);
    jest.mocked(markChatRead).mockRejectedValue(axiosError(500));
    const { result } = await renderHookWithProviders(
      () => useMarkChatRead(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.mutateAsync(9).catch(() => {}));

    expect(isInvalidated(queryClient, ["chats"])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", CHAT_ID])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", "unread", "count"])).toBe(true);
  });
});

describe("useMarkReadWhileOpen", () => {
  function messages(...ids: number[]): ChatMessageResponse[] {
    return ids.map((id) => makeTextMessage({ id }));
  }

  /** A live message lands in the cache, and React Query notifies the screen. */
  async function receive(queryClient: QueryClient, id: number) {
    await act(() => {
      queryClient.setQueryData<
        InfiniteData<ChatMessageResponse[], number | null>
      >(
        ["chats", CHAT_ID, "messages"],
        (data) =>
          data && {
            ...data,
            pages: [
              [makeTextMessage({ id }), ...data.pages[0]],
              ...data.pages.slice(1),
            ],
          },
      );
    });
    await act(() => jest.advanceTimersByTime(0));
  }

  type Props = { readUpTo: number | null | undefined };

  async function renderOpenChat(
    options: {
      newest?: number[];
      lastRead?: number | null;
      readUpTo?: number | null;
    } = {},
  ) {
    const { newest = [12, 11, 10], lastRead = 5 } = options;
    const readUpTo = "readUpTo" in options ? options.readUpTo : 5;
    const queryClient = createTestQueryClient();
    seedLists(queryClient);
    jest
      .mocked(getChatMessages)
      .mockResolvedValue(axiosResponse(messages(...newest)));
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(makeChat({ id: CHAT_ID, lastReadMessageId: lastRead })),
      );
    const view = await renderHookWithProviders(
      ({ readUpTo: upTo }: Props) => useMarkReadWhileOpen(CHAT_ID, upTo),
      { queryClient, initialProps: { readUpTo } },
    );
    return { ...view, queryClient };
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(useIsFocused).mockReturnValue(true);
    jest.mocked(markChatRead).mockResolvedValue(axiosResponse(undefined));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("marks the newest message read as soon as the messages have loaded", async () => {
    const { queryClient } = await renderOpenChat();

    await waitFor(() => expect(markChatRead).toHaveBeenCalledWith(CHAT_ID, 12));
    expect(markChatRead).toHaveBeenCalledTimes(1);
    expect(lastReadOf(queryClient)).toBe(12);
    expect(unreadOf(queryClient, CHAT_ID)).toBe(0);
  });

  it("marks a chat with nothing read before", async () => {
    await renderOpenChat({ lastRead: null, readUpTo: null });

    await waitFor(() => expect(markChatRead).toHaveBeenCalledWith(CHAT_ID, 12));
  });

  it("waits for the read position from opening the chat", async () => {
    const { rerender } = await renderOpenChat({ readUpTo: undefined });
    await act(() => jest.advanceTimersByTime(5000));
    expect(markChatRead).not.toHaveBeenCalled();

    await rerender({ readUpTo: 5 });

    await waitFor(() => expect(markChatRead).toHaveBeenCalledWith(CHAT_ID, 12));
  });

  it("does nothing when everything is already read", async () => {
    await renderOpenChat({ newest: [5, 4], lastRead: 5 });

    await act(() => jest.advanceTimersByTime(5000));

    expect(getChatMessages).toHaveBeenCalled();
    expect(markChatRead).not.toHaveBeenCalled();
  });

  it("does nothing for a chat without messages", async () => {
    await renderOpenChat({ newest: [], lastRead: null, readUpTo: null });

    await act(() => jest.advanceTimersByTime(5000));

    expect(getChatMessages).toHaveBeenCalled();
    expect(markChatRead).not.toHaveBeenCalled();
  });

  it("waits until the screen is focused", async () => {
    jest.mocked(useIsFocused).mockReturnValue(false);
    const { rerender } = await renderOpenChat();
    await act(() => jest.advanceTimersByTime(5000));
    expect(markChatRead).not.toHaveBeenCalled();

    jest.mocked(useIsFocused).mockReturnValue(true);
    await rerender({ readUpTo: 5 });

    await waitFor(() => expect(markChatRead).toHaveBeenCalledWith(CHAT_ID, 12));
  });

  it("marks messages that arrive while the chat is open after a second", async () => {
    const { queryClient } = await renderOpenChat();
    await waitFor(() => expect(markChatRead).toHaveBeenCalledTimes(1));

    await receive(queryClient, 13);
    await act(() => jest.advanceTimersByTime(999));
    expect(markChatRead).toHaveBeenCalledTimes(1);

    await act(() => jest.advanceTimersByTime(1));
    expect(markChatRead).toHaveBeenLastCalledWith(CHAT_ID, 13);
  });

  it("marks only the last of several quick messages", async () => {
    const { queryClient } = await renderOpenChat();
    await waitFor(() => expect(markChatRead).toHaveBeenCalledTimes(1));

    await receive(queryClient, 13);
    await act(() => jest.advanceTimersByTime(500));
    await receive(queryClient, 14);
    await act(() => jest.advanceTimersByTime(1000));

    expect(markChatRead).toHaveBeenCalledTimes(2);
    expect(markChatRead).toHaveBeenLastCalledWith(CHAT_ID, 14);
  });

  it("does not retry a failed message, but tries again for the next one", async () => {
    jest.mocked(markChatRead).mockRejectedValueOnce(axiosError(500));
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(makeChat({ id: CHAT_ID, lastReadMessageId: 5 })),
      );
    const { queryClient, rerender } = await renderOpenChat();
    await waitFor(() => expect(markChatRead).toHaveBeenCalledTimes(1));
    // The failure reloads the chat, which still has the old read position.
    await waitFor(() => expect(lastReadOf(queryClient)).toBe(5));
    await act(() => jest.advanceTimersByTime(5000));
    expect(markChatRead).toHaveBeenCalledTimes(1);

    // Leaving and coming back to the screen does not retry the same message.
    jest.mocked(useIsFocused).mockReturnValue(false);
    await rerender({ readUpTo: 5 });
    jest.mocked(useIsFocused).mockReturnValue(true);
    await rerender({ readUpTo: 5 });
    await act(() => jest.advanceTimersByTime(5000));
    expect(markChatRead).toHaveBeenCalledTimes(1);

    await receive(queryClient, 13);
    await act(() => jest.advanceTimersByTime(1000));

    expect(markChatRead).toHaveBeenCalledTimes(2);
    expect(markChatRead).toHaveBeenLastCalledWith(CHAT_ID, 13);
  });

  it("cancels a scheduled read when the chat closes", async () => {
    const { queryClient, unmount } = await renderOpenChat();
    await waitFor(() => expect(markChatRead).toHaveBeenCalledTimes(1));
    await receive(queryClient, 13);

    await unmount();
    await act(() => jest.advanceTimersByTime(5000));

    expect(markChatRead).toHaveBeenCalledTimes(1);
  });
});
