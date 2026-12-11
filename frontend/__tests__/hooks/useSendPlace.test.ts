import { act } from "@testing-library/react-native";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";

import { useSendPlace, type SendPlaceResult } from "@/hooks/useSendPlace";
import { openDirectChat, sendChatMessage } from "@/lib/api/chats";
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
  makeFriend,
  makeGroupChatSummary,
  makePlace,
  makePlaceMessage,
  networkError,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

const PLACE = makePlace();

function seededClient() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(["friends"], [makeFriend()]);
  queryClient.setQueryData<ChatSummaryResponse[]>(
    ["chats"],
    [makeDirectChatSummary({ id: 50 }), makeGroupChatSummary({ id: 51 })],
  );
  for (const chatId of [50, 51]) {
    queryClient.setQueryData<
      InfiniteData<ChatMessageResponse[], number | null>
    >(["chats", chatId, "messages"], { pages: [[]], pageParams: [null] });
  }
  return queryClient;
}

function newestMessage(queryClient: QueryClient, chatId: number) {
  return queryClient.getQueryData<InfiniteData<ChatMessageResponse[]>>([
    "chats",
    chatId,
    "messages",
  ])?.pages[0][0];
}

async function sendPlace(
  queryClient: QueryClient,
  targets: Parameters<
    ReturnType<typeof useSendPlace>["mutateAsync"]
  >[0]["targets"],
) {
  const { result } = await renderHookWithProviders(() => useSendPlace(), {
    queryClient,
  });
  let results: SendPlaceResult[] = [];
  await run(async () => {
    results = await result.current.mutateAsync({ place: PLACE, targets });
  });
  return results;
}

/** Runs a mutation, then lets React Query deliver its batched observer updates in act. */
async function run(mutation: () => Promise<unknown>) {
  await act(mutation);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe("useSendPlace", () => {
  it("sends the place to a group and adds it to that chat's caches", async () => {
    const message = makePlaceMessage({ id: 201, clientId: "c-1" });
    jest.mocked(sendChatMessage).mockResolvedValue(axiosResponse(message));
    const queryClient = seededClient();
    queryClient.setQueryData(
      ["chats", 51],
      makeChat({ id: 51, lastReadMessageId: 100 }),
    );

    const results = await sendPlace(queryClient, [
      { target: { kind: "group", chatId: 51 }, clientId: "c-1" },
    ]);

    expect(results).toEqual([
      { target: { kind: "group", chatId: 51 }, ok: true },
    ]);
    expect(sendChatMessage).toHaveBeenCalledWith(51, {
      place: PLACE,
      clientId: "c-1",
    });
    expect(openDirectChat).not.toHaveBeenCalled();
    expect(newestMessage(queryClient, 51)).toEqual(message);
    expect(
      queryClient.getQueryData<ChatSummaryResponse[]>(["chats"])?.[0],
    ).toEqual(expect.objectContaining({ id: 51, lastMessage: message }));
    expect(
      queryClient.getQueryData<ChatResponse>(["chats", 51])?.lastReadMessageId,
    ).toBe(201);
  });

  it("opens the direct chat with a friend first and caches it", async () => {
    const chat = makeChat({ id: 50 });
    const message = makePlaceMessage({ id: 202 });
    jest.mocked(openDirectChat).mockResolvedValue(axiosResponse(chat));
    jest.mocked(sendChatMessage).mockResolvedValue(axiosResponse(message));
    const queryClient = seededClient();

    const results = await sendPlace(queryClient, [
      { target: { kind: "friend", userId: 2 }, clientId: "c-2" },
    ]);

    expect(results).toEqual([
      { target: { kind: "friend", userId: 2 }, ok: true },
    ]);
    expect(openDirectChat).toHaveBeenCalledWith(2);
    expect(sendChatMessage).toHaveBeenCalledWith(50, {
      place: PLACE,
      clientId: "c-2",
    });
    expect(queryClient.getQueryData(["chats", 50])).toEqual({
      ...chat,
      lastReadMessageId: 202,
    });
    expect(newestMessage(queryClient, 50)).toEqual(message);
  });

  it("reports each target separately and keeps the friend list when failures are temporary", async () => {
    const failure = networkError();
    jest
      .mocked(sendChatMessage)
      .mockResolvedValueOnce(axiosResponse(makePlaceMessage({ id: 203 })))
      .mockRejectedValueOnce(failure);
    const queryClient = seededClient();

    const results = await sendPlace(queryClient, [
      { target: { kind: "group", chatId: 51 }, clientId: "a" },
      { target: { kind: "group", chatId: 52 }, clientId: "b" },
    ]);

    expect(results).toEqual([
      { target: { kind: "group", chatId: 51 }, ok: true },
      { target: { kind: "group", chatId: 52 }, ok: false, error: failure },
    ]);
    expect(queryClient.getQueryState(["friends"])?.isInvalidated).toBe(false);
  });

  it.each([
    { code: "NOT_FRIENDS", step: "send" },
    { code: "USER_NOT_FOUND", step: "open" },
  ])(
    "refreshes the friend list when a friend is gone ($code)",
    async ({ code, step }) => {
      const error = axiosError(step === "open" ? 404 : 403, { code });
      if (step === "open") {
        jest.mocked(openDirectChat).mockRejectedValue(error);
      } else {
        jest
          .mocked(openDirectChat)
          .mockResolvedValue(axiosResponse(makeChat({ id: 50 })));
        jest.mocked(sendChatMessage).mockRejectedValue(error);
      }
      const queryClient = seededClient();

      const results = await sendPlace(queryClient, [
        { target: { kind: "friend", userId: 2 }, clientId: "c" },
      ]);

      expect(results).toEqual([
        { target: { kind: "friend", userId: 2 }, ok: false, error },
      ]);
      expect(queryClient.getQueryState(["friends"])?.isInvalidated).toBe(true);
    },
  );
});
