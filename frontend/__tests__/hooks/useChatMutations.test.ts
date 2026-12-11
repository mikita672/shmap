import { act, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";

import {
  createGroupMutationKey,
  useAddChatMembers,
  useCreateGroup,
  useLeaveChat,
  useOpenDirectChat,
} from "@/hooks/useChatMutations";
import {
  addChatMembers,
  createGroupChat,
  getChats,
  getUnreadChatCount,
  leaveChat,
  openDirectChat,
} from "@/lib/api/chats";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeDirectChatSummary,
  makeFriend,
  makeGroupChatSummary,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";
import { chatsQueryOptions } from "@/hooks/useChats";
import type { ChatSummaryResponse } from "@/lib/types/api";
import type { QueryClient } from "@tanstack/react-query";
import { useUnreadChatCount } from "@/hooks/useUnreadChatCount";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");

// The shared expo-router mock returns one navigation object from every useNavigation call.
const navigation = jest.requireMock<{ navigation: { getState: jest.Mock } }>(
  "expo-router",
).navigation;
const GROUP_REQUEST = { name: "Trip", memberIds: [2, 3] };

function notFriends() {
  return axiosError(403, {
    code: "NOT_FRIENDS",
    message: "You are not friends",
  });
}

function seededClient() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(["friends"], [makeFriend()]);
  queryClient.setQueryData(["profiles", "anna"], {
    user: { username: "anna" },
  });
  queryClient.setQueryData(["chats"], [makeDirectChatSummary()]);
  return queryClient;
}

/** Loads the chat list through its real query options, as the Chats tab does. */
async function loadChatList(
  queryClient: QueryClient,
  chats: ChatSummaryResponse[],
) {
  jest.mocked(getChats).mockResolvedValueOnce(axiosResponse(chats));
  await queryClient.fetchQuery(chatsQueryOptions);
}

function isInvalidated(
  queryClient: ReturnType<typeof createTestQueryClient>,
  key: unknown[],
) {
  return queryClient.getQueryState(key)?.isInvalidated ?? false;
}

/** Runs a mutation, then lets React Query deliver its batched observer updates in act. */
async function run(mutation: () => Promise<unknown>) {
  await act(mutation);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe("useOpenDirectChat", () => {
  it("caches the chat and opens it", async () => {
    const chat = makeChat({ id: 50 });
    jest.mocked(openDirectChat).mockResolvedValue(axiosResponse(chat));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useOpenDirectChat(),
    );

    await run(() => result.current.mutateAsync(2));

    expect(openDirectChat).toHaveBeenCalledWith(2);
    expect(queryClient.getQueryData(["chats", 50])).toEqual(chat);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]",
      params: { chatId: "50" },
    });
    expect(router.back).not.toHaveBeenCalled();
  });

  it("goes back instead when the screen below is already that chat", async () => {
    jest
      .mocked(openDirectChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 50 })));
    jest.mocked(navigation.getState).mockReturnValueOnce({
      index: 1,
      routes: [
        { key: "a", name: "chat/[chatId]/index", params: { chatId: "50" } },
        { key: "b", name: "user/[username]" },
      ],
    } as never);
    const { result } = await renderHookWithProviders(() => useOpenDirectChat());

    await run(() => result.current.mutateAsync(2));

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "the screen below is another chat",
      state: {
        index: 1,
        routes: [
          { key: "a", name: "chat/[chatId]/index", params: { chatId: "51" } },
          { key: "b", name: "user/[username]" },
        ],
      },
    },
    {
      name: "the screen below is not a chat",
      state: {
        index: 1,
        routes: [
          { key: "a", name: "(tabs)", params: { chatId: "50" } },
          { key: "b", name: "user/[username]" },
        ],
      },
    },
    {
      name: "the screen below has no params",
      state: {
        index: 1,
        routes: [
          { key: "a", name: "chat/[chatId]/index" },
          { key: "b", name: "user/[username]" },
        ],
      },
    },
    { name: "there is no navigation state", state: undefined },
  ])("pushes the chat when $name", async ({ state }) => {
    jest
      .mocked(openDirectChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 50 })));
    jest.mocked(navigation.getState).mockReturnValueOnce(state as never);
    const { result } = await renderHookWithProviders(() => useOpenDirectChat());

    await run(() => result.current.mutateAsync(2));

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    { code: "NOT_FRIENDS", message: "You are not friends" },
    { code: "USER_NOT_FOUND", message: "User not found" },
  ])(
    "refreshes friends and profiles when the other user is $code",
    async ({ code, message }) => {
      jest
        .mocked(openDirectChat)
        .mockRejectedValue(axiosError(404, { code, message }));
      const queryClient = seededClient();
      const { result } = await renderHookWithProviders(
        () => useOpenDirectChat(),
        { queryClient },
      );

      await run(() => result.current.mutateAsync(2).catch(() => {}));

      expect(toast.error).toHaveBeenCalledWith(message);
      expect(isInvalidated(queryClient, ["friends"])).toBe(true);
      expect(isInvalidated(queryClient, ["profiles", "anna"])).toBe(true);
      expect(router.push).not.toHaveBeenCalled();
    },
  );

  it("only shows the error for other failures", async () => {
    jest.mocked(openDirectChat).mockRejectedValue(new Error(""));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useOpenDirectChat(),
      { queryClient },
    );

    await run(() => result.current.mutateAsync(2).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith("Couldn't open chat");
    expect(isInvalidated(queryClient, ["friends"])).toBe(false);
    expect(isInvalidated(queryClient, ["profiles", "anna"])).toBe(false);
  });
});

describe("useCreateGroup", () => {
  it("caches the new group, reloads the chat list and opens the group from the root", async () => {
    const chat = makeChat({ id: 77, type: "GROUP", name: "Trip" });
    const chats = [makeGroupChatSummary({ id: 77 })];
    jest.mocked(createGroupChat).mockResolvedValue(axiosResponse(chat));
    const queryClient = seededClient();
    await loadChatList(queryClient, [makeDirectChatSummary()]);
    jest.mocked(getChats).mockResolvedValue(axiosResponse(chats));
    const { result } = await renderHookWithProviders(() => useCreateGroup(), {
      queryClient,
    });

    await run(() => result.current.mutateAsync(GROUP_REQUEST));

    expect(createGroupChat).toHaveBeenCalledWith(GROUP_REQUEST);
    expect(queryClient.getQueryData(["chats", 77])).toEqual(chat);
    expect(queryClient.getQueryData(["chats"])).toEqual(chats);
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]",
      params: { chatId: "77" },
    });
    expect(
      jest.mocked(router.dismissAll).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.push).mock.invocationCallOrder[0]);
  });

  it("uses a mutation key other screens can watch", async () => {
    jest.mocked(createGroupChat).mockReturnValue(new Promise(() => {}));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useCreateGroup(),
    );

    await act(() => {
      result.current.mutate(GROUP_REQUEST);
    });

    expect(
      queryClient.isMutating({ mutationKey: createGroupMutationKey }),
    ).toBe(1);
  });

  it("refreshes the friend list when someone picked is no longer a friend", async () => {
    jest.mocked(createGroupChat).mockRejectedValue(notFriends());
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(() => useCreateGroup(), {
      queryClient,
    });

    await run(() => result.current.mutateAsync(GROUP_REQUEST).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith("You are not friends");
    expect(isInvalidated(queryClient, ["friends"])).toBe(true);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows the generic error for other failures", async () => {
    jest.mocked(createGroupChat).mockRejectedValue(new Error(""));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(() => useCreateGroup(), {
      queryClient,
    });

    await run(() => result.current.mutateAsync(GROUP_REQUEST).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith("Couldn't create group");
    expect(isInvalidated(queryClient, ["friends"])).toBe(false);
  });
});

describe("useLeaveChat", () => {
  it("forgets the chat, refreshes the list and the unread total, and closes the chat screens", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["chats", 51], makeChat({ id: 51 }));
    queryClient.setQueryData(["chats", 51, "messages"], {
      pages: [[]],
      pageParams: [null],
    });
    queryClient.setQueryData(["chats", "unread", "count"], 3);
    jest.mocked(leaveChat).mockResolvedValue(axiosResponse(undefined));
    jest
      .mocked(getUnreadChatCount)
      .mockResolvedValue(axiosResponse({ count: 1 }));
    const unread = await renderHookWithProviders(
      () => {
        // An observer keeps the unread total active, so invalidating it refetches.
        return useUnreadChatCount();
      },
      { queryClient },
    );
    await waitFor(() => expect(unread.result.current.data).toBe(1));
    jest
      .mocked(getUnreadChatCount)
      .mockResolvedValue(axiosResponse({ count: 0 }));
    await loadChatList(queryClient, [makeGroupChatSummary({ id: 51 })]);
    jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
    const { result } = await renderHookWithProviders(() => useLeaveChat(), {
      queryClient,
    });

    await run(() => result.current.mutateAsync(51));

    expect(leaveChat).toHaveBeenCalledWith(51);
    expect(queryClient.getQueryData(["chats", 51])).toBeUndefined();
    expect(queryClient.getQueryData(["chats", 51, "messages"])).toBeUndefined();
    expect(queryClient.getQueryData(["chats"])).toEqual([]);
    await waitFor(() =>
      expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(0),
    );
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
  });

  it("shows an error and stays when leaving fails", async () => {
    jest.mocked(leaveChat).mockRejectedValue(new Error(""));
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["chats", 51], makeChat({ id: 51 }));
    const { result } = await renderHookWithProviders(() => useLeaveChat(), {
      queryClient,
    });

    await run(() => result.current.mutateAsync(51).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith("Couldn't leave group");
    expect(queryClient.getQueryData(["chats", 51])).toBeDefined();
    expect(router.dismissAll).not.toHaveBeenCalled();
  });
});

describe("useAddChatMembers", () => {
  it("caches the updated group, reloads the list, reports it and goes back", async () => {
    const chat = makeChat({ id: 51 });
    const chats = [makeGroupChatSummary({ id: 51 })];
    jest.mocked(addChatMembers).mockResolvedValue(axiosResponse(chat));
    const queryClient = seededClient();
    await loadChatList(queryClient, [makeDirectChatSummary()]);
    jest.mocked(getChats).mockResolvedValue(axiosResponse(chats));
    const onAdded = jest.fn();
    const { result } = await renderHookWithProviders(
      () => useAddChatMembers({ onAdded }),
      {
        queryClient,
      },
    );

    await run(() =>
      result.current.mutateAsync({ chatId: 51, userIds: [4, 5] }),
    );

    expect(addChatMembers).toHaveBeenCalledWith(51, [4, 5]);
    expect(queryClient.getQueryData(["chats", 51])).toEqual(chat);
    expect(queryClient.getQueryData(["chats"])).toEqual(chats);
    expect(onAdded).toHaveBeenCalledWith(chat);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("works without an onAdded callback", async () => {
    jest
      .mocked(addChatMembers)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51 })));
    const { result } = await renderHookWithProviders(() => useAddChatMembers());

    await run(() => result.current.mutateAsync({ chatId: 51, userIds: [4] }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("refreshes the chat list when the group no longer exists", async () => {
    jest
      .mocked(addChatMembers)
      .mockRejectedValue(
        axiosError(404, { code: "CHAT_NOT_FOUND", message: "Chat not found" }),
      );
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useAddChatMembers(),
      { queryClient },
    );

    await run(() =>
      result.current.mutateAsync({ chatId: 51, userIds: [4] }).catch(() => {}),
    );

    expect(toast.error).toHaveBeenCalledWith("Chat not found");
    expect(isInvalidated(queryClient, ["chats"])).toBe(true);
    expect(isInvalidated(queryClient, ["friends"])).toBe(false);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("refreshes friends and the group when someone picked is no longer a friend", async () => {
    jest.mocked(addChatMembers).mockRejectedValue(notFriends());
    const queryClient = seededClient();
    queryClient.setQueryData(["chats", 51], makeChat({ id: 51 }));
    queryClient.setQueryData(["chats", 51, "messages"], {
      pages: [[]],
      pageParams: [null],
    });
    const { result } = await renderHookWithProviders(
      () => useAddChatMembers(),
      { queryClient },
    );

    await run(() =>
      result.current.mutateAsync({ chatId: 51, userIds: [4] }).catch(() => {}),
    );

    expect(toast.error).toHaveBeenCalledWith("You are not friends");
    expect(isInvalidated(queryClient, ["friends"])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", 51])).toBe(true);
    expect(isInvalidated(queryClient, ["chats", 51, "messages"])).toBe(false);
    expect(isInvalidated(queryClient, ["chats"])).toBe(false);
  });

  it("shows the generic error for other failures", async () => {
    jest.mocked(addChatMembers).mockRejectedValue(new Error(""));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useAddChatMembers(),
      { queryClient },
    );

    await run(() =>
      result.current.mutateAsync({ chatId: 51, userIds: [4] }).catch(() => {}),
    );

    expect(toast.error).toHaveBeenCalledWith("Couldn't add members");
    expect(isInvalidated(queryClient, ["friends"])).toBe(false);
    expect(isInvalidated(queryClient, ["chats"])).toBe(false);
  });
});
