import type { InfiniteData, QueryClient } from "@tanstack/react-query";

import { chatQueryOptions } from "@/hooks/useChat";
import { chatMessagesQueryOptions } from "@/hooks/useChatMessages";
import { chatsQueryOptions } from "@/hooks/useChats";
import { routeQueryOptions } from "@/hooks/useRoute";
import { unreadChatCountQueryOptions } from "@/hooks/useUnreadChatCount";
import {
  addMessageToCache,
  addMessageToChatList,
  addToUnreadTotal,
  applyChatRead,
  getChatUnreadCount,
  markRouteDeleted,
  moveReadPosition,
  refetchUnreadTotal,
  setChatUnreadCount,
  setUnreadTotal,
} from "@/lib/chat-cache";
import type { ChatMessageResponse } from "@/lib/types/api";
import { createTestQueryClient } from "@/test/utils";
import {
  makeChat,
  makeDirectChatSummary,
  makeGroupChatSummary,
  makeRoute,
  makeRouteMessage,
  makeTextMessage,
} from "@/test/fixtures";

const CHATS_KEY = chatsQueryOptions.queryKey;
const TOTAL_KEY = unreadChatCountQueryOptions.queryKey;

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = createTestQueryClient();
});

function seedChats() {
  const chats = [
    makeGroupChatSummary({
      id: 51,
      unreadCount: 2,
      lastMessage: makeTextMessage({ id: 110 }),
    }),
    makeDirectChatSummary({
      id: 50,
      unreadCount: 0,
      lastMessage: makeTextMessage({ id: 100 }),
    }),
    makeDirectChatSummary({ id: 52, unreadCount: 1, lastMessage: null }),
  ];
  queryClient.setQueryData(CHATS_KEY, chats);
  return chats;
}

function chats() {
  return queryClient.getQueryData(CHATS_KEY);
}

function messagesKey(chatId: number) {
  return chatMessagesQueryOptions(chatId).queryKey;
}

function seedMessages(chatId: number, pages: ChatMessageResponse[][]) {
  const data: InfiniteData<ChatMessageResponse[], number | null> = {
    pages,
    pageParams: pages.map((_, index) => (index === 0 ? null : 1000 - index)),
  };
  queryClient.setQueryData(messagesKey(chatId), data);
  return data;
}

describe("getChatUnreadCount", () => {
  it("returns 0 while the chat list is not loaded", () => {
    expect(getChatUnreadCount(queryClient, 51)).toBe(0);
  });

  it("returns the unread count of a chat in the list", () => {
    seedChats();
    expect(getChatUnreadCount(queryClient, 51)).toBe(2);
  });

  it("returns 0 for a chat that is not in the list", () => {
    seedChats();
    expect(getChatUnreadCount(queryClient, 99)).toBe(0);
  });
});

describe("setChatUnreadCount", () => {
  it("changes the unread count of one chat only", () => {
    const [group, direct, empty] = seedChats();

    setChatUnreadCount(queryClient, 51, 0);

    expect(chats()).toEqual([{ ...group, unreadCount: 0 }, direct, empty]);
    expect(chats()?.[1]).toBe(direct);
  });

  it("does not create the chat list", () => {
    setChatUnreadCount(queryClient, 51, 3);
    expect(chats()).toBeUndefined();
  });
});

describe("unread total", () => {
  it("sets the total", () => {
    setUnreadTotal(queryClient, 4);
    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(4);
  });

  it("adds to a loaded total", () => {
    setUnreadTotal(queryClient, 4);

    addToUnreadTotal(queryClient, 2);

    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(6);
  });

  it("never goes below zero", () => {
    setUnreadTotal(queryClient, 1);

    addToUnreadTotal(queryClient, -3);

    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(0);
  });

  it("does not create a total that was never loaded", () => {
    addToUnreadTotal(queryClient, 1);
    expect(queryClient.getQueryData(TOTAL_KEY)).toBeUndefined();
  });

  it("refetches only the total", async () => {
    setUnreadTotal(queryClient, 4);
    seedChats();
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await refetchUnreadTotal(queryClient);

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: TOTAL_KEY,
      exact: true,
    });
    expect(queryClient.getQueryState(TOTAL_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(CHATS_KEY)?.isInvalidated).toBe(false);
  });
});

describe("moveReadPosition", () => {
  const key = chatQueryOptions(50).queryKey;

  it("moves the read position forward", () => {
    queryClient.setQueryData(key, makeChat({ id: 50, lastReadMessageId: 100 }));

    moveReadPosition(queryClient, 50, 105);

    expect(queryClient.getQueryData(key)?.lastReadMessageId).toBe(105);
  });

  it("sets the first read position", () => {
    queryClient.setQueryData(
      key,
      makeChat({ id: 50, lastReadMessageId: null }),
    );

    moveReadPosition(queryClient, 50, 1);

    expect(queryClient.getQueryData(key)?.lastReadMessageId).toBe(1);
  });

  it.each([100, 90])("never moves it back to %i", (messageId) => {
    const chat = makeChat({ id: 50, lastReadMessageId: 100 });
    queryClient.setQueryData(key, chat);

    moveReadPosition(queryClient, 50, messageId);

    expect(queryClient.getQueryData(key)).toBe(chat);
  });

  it("does not create a chat that is not loaded", () => {
    moveReadPosition(queryClient, 50, 105);
    expect(queryClient.getQueryData(key)).toBeUndefined();
  });
});

describe("applyChatRead", () => {
  it("updates the chat's unread count, read position and the total", () => {
    seedChats();
    const key = chatQueryOptions(51).queryKey;
    queryClient.setQueryData(key, makeChat({ id: 51, lastReadMessageId: 100 }));
    setUnreadTotal(queryClient, 3);

    applyChatRead(queryClient, {
      chatId: 51,
      lastReadMessageId: 110,
      unreadCount: 0,
      totalUnreadCount: 1,
    });

    expect(getChatUnreadCount(queryClient, 51)).toBe(0);
    expect(queryClient.getQueryData(key)?.lastReadMessageId).toBe(110);
    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(1);
  });
});

describe("addMessageToChatList", () => {
  it("moves the chat to the top with the new last message", () => {
    const [group, direct, empty] = seedChats();
    setUnreadTotal(queryClient, 3);
    const message = makeTextMessage({ id: 120, text: "New" });

    addMessageToChatList(queryClient, 50, message);

    expect(chats()).toEqual([
      { ...direct, lastMessage: message },
      group,
      empty,
    ]);
    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(3);
  });

  it("counts an incoming message as unread in the chat and the total", () => {
    const [group] = seedChats();
    setUnreadTotal(queryClient, 3);

    addMessageToChatList(queryClient, 51, makeTextMessage({ id: 120 }), true);

    expect(chats()?.[0]).toMatchObject({
      id: 51,
      unreadCount: group.unreadCount + 1,
    });
    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(4);
  });

  it("adds the first message of an empty chat", () => {
    seedChats();
    const message = makeTextMessage({ id: 1 });

    addMessageToChatList(queryClient, 52, message, true);

    expect(chats()?.[0]).toMatchObject({
      id: 52,
      lastMessage: message,
      unreadCount: 2,
    });
  });

  it.each([110, 105])(
    "ignores message %i that is not newer than the chat's last message",
    (id) => {
      const before = seedChats();
      setUnreadTotal(queryClient, 3);
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      addMessageToChatList(queryClient, 51, makeTextMessage({ id }), true);

      expect(chats()).toBe(before);
      expect(queryClient.getQueryData(TOTAL_KEY)).toBe(3);
      expect(invalidate).not.toHaveBeenCalled();
    },
  );

  it("refetches the chat list when the chat is not in it", () => {
    const before = seedChats();
    setUnreadTotal(queryClient, 3);
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    addMessageToChatList(queryClient, 99, makeTextMessage({ id: 500 }), true);

    expect(chats()).toBe(before);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: CHATS_KEY,
      exact: true,
    });
    // The new chat's message still counts towards the total.
    expect(queryClient.getQueryData(TOTAL_KEY)).toBe(4);
  });

  it("refetches the chat list when it is not loaded", () => {
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    addMessageToChatList(queryClient, 50, makeTextMessage({ id: 500 }));

    expect(chats()).toBeUndefined();
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: CHATS_KEY,
      exact: true,
    });
  });
});

describe("addMessageToCache", () => {
  it("puts a new message at the top of the newest page", () => {
    const older = [makeTextMessage({ id: 90 })];
    seedMessages(50, [
      [makeTextMessage({ id: 101 }), makeTextMessage({ id: 100 })],
      older,
    ]);
    const message = makeTextMessage({ id: 102 });

    addMessageToCache(queryClient, 50, message);

    const data = queryClient.getQueryData(messagesKey(50));
    expect(data?.pages.map((page) => page.map((cached) => cached.id))).toEqual([
      [102, 101, 100],
      [90],
    ]);
    expect(data?.pages[1]).toBe(older);
    expect(data?.pageParams).toEqual([null, 999]);
  });

  it.each([
    ["the newest page", 101],
    ["an older page", 90],
  ])("ignores a message already in %s", (_, id) => {
    const before = seedMessages(50, [
      [makeTextMessage({ id: 101 })],
      [makeTextMessage({ id: 90 })],
    ]);

    addMessageToCache(queryClient, 50, makeTextMessage({ id }));

    expect(queryClient.getQueryData(messagesKey(50))).toBe(before);
  });

  it("starts a page when the loaded data has none", () => {
    seedMessages(50, []);
    const message = makeTextMessage({ id: 1 });

    addMessageToCache(queryClient, 50, message);

    expect(queryClient.getQueryData(messagesKey(50))?.pages).toEqual([
      [message],
    ]);
  });

  it("does not create messages for a chat that is not loaded", () => {
    addMessageToCache(queryClient, 50, makeTextMessage({ id: 1 }));
    expect(queryClient.getQueryData(messagesKey(50))).toBeUndefined();
  });

  it("leaves other chats alone", () => {
    const other = seedMessages(51, [[makeTextMessage({ id: 5 })]]);
    seedMessages(50, [[]]);

    addMessageToCache(queryClient, 50, makeTextMessage({ id: 6 }));

    expect(queryClient.getQueryData(messagesKey(51))).toBe(other);
  });
});

describe("markRouteDeleted", () => {
  it("unlinks every card of the route and shows the route's latest name", () => {
    queryClient.setQueryData(
      routeQueryOptions(300).queryKey,
      makeRoute({ id: 300, name: "Renamed" }),
    );
    const untouched = [makeTextMessage({ id: 80 })];
    seedMessages(50, [
      [
        makeRouteMessage({
          id: 102,
          route: { id: 300, name: "Old Town walk" },
        }),
        makeTextMessage({ id: 101 }),
        makeRouteMessage({ id: 100, route: { id: 301, name: "Other route" } }),
      ],
      untouched,
      [makeRouteMessage({ id: 70, route: { id: 300, name: "Older name" } })],
    ]);

    markRouteDeleted(queryClient, 50, 300);

    const pages = queryClient.getQueryData(messagesKey(50))?.pages;
    expect(pages?.[0].map((message) => message.route)).toEqual([
      { id: null, name: "Renamed" },
      null,
      { id: 301, name: "Other route" },
    ]);
    expect(pages?.[1]).toBe(untouched);
    expect(pages?.[2][0].route).toEqual({ id: null, name: "Renamed" });
  });

  it("keeps each card's own name when the route is not cached", () => {
    seedMessages(50, [
      [
        makeRouteMessage({ id: 102, route: { id: 300, name: "Newest name" } }),
        makeRouteMessage({ id: 90, route: { id: 300, name: "Old name" } }),
      ],
    ]);

    markRouteDeleted(queryClient, 50, 300);

    expect(
      queryClient
        .getQueryData(messagesKey(50))
        ?.pages[0].map((message) => message.route),
    ).toEqual([
      { id: null, name: "Newest name" },
      { id: null, name: "Old name" },
    ]);
  });

  it("keeps the same data when the chat has no card of the route", () => {
    const before = seedMessages(50, [
      [
        makeRouteMessage({ id: 100, route: { id: 301, name: "Other" } }),
        makeTextMessage({ id: 99 }),
      ],
    ]);

    markRouteDeleted(queryClient, 50, 300);

    expect(queryClient.getQueryData(messagesKey(50))).toBe(before);
  });

  it("does not create messages for a chat that is not loaded", () => {
    markRouteDeleted(queryClient, 50, 300);
    expect(queryClient.getQueryData(messagesKey(50))).toBeUndefined();
  });
});
