import { act, waitFor } from "@testing-library/react-native";
import type { InfiniteData } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { toast } from "sonner-native";

import { useChat } from "@/hooks/useChat";
import { useOutgoingMessages, useSendMessage } from "@/hooks/useSendMessage";
import { getChat, sendChatMessage } from "@/lib/api/chats";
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
  makePlace,
  makePlaceMessage,
  makeTextMessage,
  networkError,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));

const CHAT_ID = 50;

function seededClient() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData<InfiniteData<ChatMessageResponse[], number | null>>(
    ["chats", CHAT_ID, "messages"],
    { pages: [[makeTextMessage({ id: 100 })]], pageParams: [null] },
  );
  queryClient.setQueryData<ChatSummaryResponse[]>(
    ["chats"],
    [makeDirectChatSummary({ id: 60 }), makeDirectChatSummary({ id: CHAT_ID })],
  );
  queryClient.setQueryData(
    ["chats", CHAT_ID],
    makeChat({ id: CHAT_ID, lastReadMessageId: 100 }),
  );
  return queryClient;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function useChatSending(chatId: number) {
  return { ...useSendMessage(chatId), ...useOutgoingMessages(chatId) };
}

let uuid = 0;
// Sends stay in the mutation cache for 24 h; fake timers keep that gc timer from
// outliving the test. queueMicrotask stays real: a faked one would run like a timer, after
// React Query has settled, and hide a cleanup that runs too early (SCRUM-184).
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  uuid = 0;
  jest.mocked(Crypto.randomUUID).mockImplementation(() => `client-${++uuid}`);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useSendMessage", () => {
  it("sends text with a fresh client id and adds the saved message to the caches", async () => {
    const saved = makeTextMessage({
      id: 101,
      text: "Hi",
      clientId: "client-1",
    });
    jest.mocked(sendChatMessage).mockResolvedValue(axiosResponse(saved));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useSendMessage(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.send({ text: "Hi" }));

    await waitFor(() =>
      expect(
        queryClient.getQueryData<InfiniteData<ChatMessageResponse[]>>([
          "chats",
          CHAT_ID,
          "messages",
        ])?.pages[0][0],
      ).toEqual(saved),
    );
    expect(sendChatMessage).toHaveBeenCalledWith(CHAT_ID, {
      text: "Hi",
      clientId: "client-1",
    });
    const chats = queryClient.getQueryData<ChatSummaryResponse[]>(["chats"]);
    expect(chats?.[0]).toEqual(
      expect.objectContaining({
        id: CHAT_ID,
        lastMessage: saved,
        unreadCount: 0,
      }),
    );
    expect(
      queryClient.getQueryData<ChatResponse>(["chats", CHAT_ID])
        ?.lastReadMessageId,
    ).toBe(101);
  });

  it("forgets sent messages", async () => {
    jest
      .mocked(sendChatMessage)
      .mockResolvedValue(axiosResponse(makeTextMessage({ id: 101 })));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useSendMessage(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.send({ text: "Hi" }));
    await act(() => jest.advanceTimersByTime(1000));

    expect(sendChatMessage).toHaveBeenCalledTimes(1);
    expect(queryClient.getMutationCache().getAll()).toEqual([]);
  });

  it("sends a place", async () => {
    const place = makePlace();
    jest
      .mocked(sendChatMessage)
      .mockResolvedValue(axiosResponse(makePlaceMessage({ id: 101 })));
    const { result } = await renderHookWithProviders(
      () => useSendMessage(CHAT_ID),
      {
        queryClient: seededClient(),
      },
    );

    await act(() => result.current.send({ place }));

    expect(sendChatMessage).toHaveBeenCalledWith(CHAT_ID, {
      place,
      clientId: "client-1",
    });
  });

  it("sends messages of one chat one after another", async () => {
    const first =
      deferred<ReturnType<typeof axiosResponse<ChatMessageResponse>>>();
    jest
      .mocked(sendChatMessage)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(axiosResponse(makeTextMessage({ id: 102 })));
    const { result } = await renderHookWithProviders(
      () => useSendMessage(CHAT_ID),
      {
        queryClient: seededClient(),
      },
    );

    await act(() => {
      result.current.send({ text: "one" });
      result.current.send({ text: "two" });
    });
    expect(sendChatMessage).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve(axiosResponse(makeTextMessage({ id: 101 })));
    });

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
    expect(sendChatMessage).toHaveBeenLastCalledWith(CHAT_ID, {
      text: "two",
      clientId: "client-2",
    });
  });

  it("tells the user they can only message friends, hides the message and reloads the chat", async () => {
    jest.mocked(sendChatMessage).mockRejectedValue(
      axiosError(403, {
        code: "NOT_FRIENDS",
        message: "You can no longer message Anna",
      }),
    );
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.send({ text: "Hi" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "You can no longer message Anna",
      ),
    );
    expect(queryClient.getQueryState(["chats", CHAT_ID])?.isInvalidated).toBe(
      true,
    );
    await act(() => jest.advanceTimersByTime(1000));
    expect(result.current.outgoing).toEqual([]);
  });

  it("removes a send rejected with NOT_FRIENDS from the mutation cache", async () => {
    jest
      .mocked(sendChatMessage)
      .mockRejectedValue(axiosError(403, { code: "NOT_FRIENDS" }));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useSendMessage(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.send({ text: "Hi" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await act(() => jest.advanceTimersByTime(1000));

    expect(
      queryClient
        .getMutationCache()
        .findAll({ mutationKey: ["chats", CHAT_ID, "send"] }),
    ).toEqual([]);
  });

  it("removes a rejected message before the chat has reloaded", async () => {
    const response =
      deferred<ReturnType<typeof axiosResponse<ChatMessageResponse>>>();
    jest.mocked(sendChatMessage).mockReturnValue(response.promise);
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHookWithProviders(
      () => {
        useChat(CHAT_ID);
        return useChatSending(CHAT_ID);
      },
      { queryClient: seededClient() },
    );
    await act(() => result.current.send({ text: "Hi" }));
    await waitFor(() => expect(result.current.outgoing).toHaveLength(1));
    jest.mocked(getChat).mockClear();

    await act(async () =>
      response.reject(axiosError(403, { code: "NOT_FRIENDS" })),
    );
    await act(() => jest.advanceTimersByTime(1000));

    expect(getChat).toHaveBeenCalledTimes(1);
    expect(result.current.outgoing).toEqual([]);
  });

  it("keeps other failed messages for a retry without a toast", async () => {
    jest.mocked(sendChatMessage).mockRejectedValue(networkError());
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      { queryClient },
    );

    await act(() => result.current.send({ text: "Hi" }));

    await waitFor(() =>
      expect(result.current.outgoing).toEqual([
        {
          submittedAt: expect.any(Number),
          content: { text: "Hi", clientId: "client-1" },
          failed: true,
        },
      ]),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(queryClient.getQueryState(["chats", CHAT_ID])?.isInvalidated).toBe(
      false,
    );
  });
});

describe("useOutgoingMessages", () => {
  it("lists messages that are still being sent", async () => {
    jest.mocked(sendChatMessage).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      {
        queryClient: seededClient(),
      },
    );

    await act(() => result.current.send({ text: "Hi" }));

    await waitFor(() =>
      expect(result.current.outgoing).toEqual([
        {
          submittedAt: expect.any(Number),
          content: { text: "Hi", clientId: "client-1" },
          failed: false,
        },
      ]),
    );
  });

  it("does not list messages of other chats or sent messages", async () => {
    jest
      .mocked(sendChatMessage)
      .mockResolvedValue(axiosResponse(makeTextMessage({ id: 101 })));
    const queryClient = seededClient();
    const sender = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      { queryClient },
    );
    const other = await renderHookWithProviders(() => useOutgoingMessages(60), {
      queryClient,
    });

    await act(() => sender.result.current.send({ text: "Hi" }));

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sender.result.current.outgoing).toEqual([]));
    expect(other.result.current.outgoing).toEqual([]);
  });

  it("retries a failed message with the same client id and replaces it", async () => {
    jest
      .mocked(sendChatMessage)
      .mockRejectedValueOnce(networkError())
      .mockReturnValueOnce(new Promise(() => {}));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      { queryClient },
    );
    await act(() => result.current.send({ text: "Hi" }));
    await waitFor(() => expect(result.current.outgoing[0]?.failed).toBe(true));

    await act(() => result.current.retry(result.current.outgoing[0]));

    expect(sendChatMessage).toHaveBeenLastCalledWith(CHAT_ID, {
      text: "Hi",
      clientId: "client-1",
    });
    await waitFor(() =>
      expect(result.current.outgoing).toEqual([
        expect.objectContaining({
          content: { text: "Hi", clientId: "client-1" },
          failed: false,
        }),
      ]),
    );
    expect(queryClient.getMutationCache().findAll({ status: "error" })).toEqual(
      [],
    );
  });

  it("still re-sends when the failed attempt is already gone", async () => {
    jest.mocked(sendChatMessage).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHookWithProviders(
      () => useChatSending(CHAT_ID),
      {
        queryClient: seededClient(),
      },
    );

    await act(() =>
      result.current.retry({
        submittedAt: 1,
        content: { text: "Hi", clientId: "old" },
        failed: true,
      }),
    );

    expect(sendChatMessage).toHaveBeenCalledWith(CHAT_ID, {
      text: "Hi",
      clientId: "old",
    });
  });
});
