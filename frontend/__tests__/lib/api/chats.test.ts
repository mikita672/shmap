import {
  addChatMembers,
  createGroupChat,
  getChat,
  getChatMessages,
  getChats,
  getUnreadChatCount,
  leaveChat,
  markChatRead,
  openDirectChat,
  sendChatMessage,
} from "@/lib/api/chats";
import {
  makeChat,
  makeDirectChatSummary,
  makePlace,
  makeTextMessage,
} from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("chats API", () => {
  it.each([
    {
      name: "getChats",
      call: () => getChats(),
      method: "GET",
      path: "/api/v1/chats",
      body: undefined,
      data: [makeDirectChatSummary()],
    },
    {
      name: "getUnreadChatCount",
      call: () => getUnreadChatCount(),
      method: "GET",
      path: "/api/v1/chats/unread/count",
      body: undefined,
      data: { count: 3 },
    },
    {
      name: "markChatRead",
      call: () => markChatRead(7, 99),
      method: "PUT",
      path: "/api/v1/chats/7/read",
      body: { messageId: 99 },
      data: null,
    },
    {
      name: "getChat",
      call: () => getChat(7),
      method: "GET",
      path: "/api/v1/chats/7",
      body: undefined,
      data: makeChat(),
    },
    {
      name: "openDirectChat",
      call: () => openDirectChat(2),
      method: "PUT",
      path: "/api/v1/chats/direct/2",
      body: undefined,
      data: makeChat(),
    },
    {
      name: "getChatMessages without a cursor",
      call: () => getChatMessages(7, null),
      method: "GET",
      path: "/api/v1/chats/7/messages",
      body: undefined,
      data: [makeTextMessage()],
    },
    {
      name: "getChatMessages before a message",
      call: () => getChatMessages(7, 120),
      method: "GET",
      path: "/api/v1/chats/7/messages?before=120",
      body: undefined,
      data: [makeTextMessage()],
    },
    {
      name: "sendChatMessage with text",
      call: () => sendChatMessage(7, { text: "Hi!", clientId: "c-1" }),
      method: "POST",
      path: "/api/v1/chats/7/messages",
      body: { text: "Hi!", clientId: "c-1" },
      data: makeTextMessage(),
    },
    {
      name: "sendChatMessage with a place",
      call: () => sendChatMessage(7, { place: makePlace() }),
      method: "POST",
      path: "/api/v1/chats/7/messages",
      body: { place: makePlace() },
      data: makeTextMessage(),
    },
    {
      name: "createGroupChat",
      call: () => createGroupChat({ name: "Trip", memberIds: [2, 3] }),
      method: "POST",
      path: "/api/v1/chats/groups",
      body: { name: "Trip", memberIds: [2, 3] },
      data: makeChat(),
    },
    {
      name: "addChatMembers",
      call: () => addChatMembers(7, [4, 5]),
      method: "POST",
      path: "/api/v1/chats/7/members",
      body: { userIds: [4, 5] },
      data: makeChat(),
    },
    {
      name: "leaveChat",
      call: () => leaveChat(7),
      method: "DELETE",
      path: "/api/v1/chats/7/members/me",
      body: undefined,
      data: null,
    },
  ])(
    "$name sends $method $path",
    async ({ call, method, path, body, data }) => {
      respondOnce(server, data);

      const response = await call();

      expect(response.data).toEqual(data);
      expect(lastRequest(server)).toEqual(
        expect.objectContaining({ method, uri: `${API}${path}`, body }),
      );
    },
  );

  it("rejects with the server error", async () => {
    respondOnce(server, { code: "NOT_FRIENDS" }, 403);

    await expect(sendChatMessage(7, { text: "Hi" })).rejects.toMatchObject({
      response: { status: 403, data: { code: "NOT_FRIENDS" } },
    });
  });
});
