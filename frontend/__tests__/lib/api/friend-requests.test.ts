import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getIncomingRequestCount,
  getIncomingRequests,
  getSentRequests,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { makeFriendRequest } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("friend requests API", () => {
  it.each([
    {
      name: "sendFriendRequest",
      call: () => sendFriendRequest(5),
      method: "POST",
      path: "/api/v1/friend-requests",
      body: { receiverId: 5 },
      data: { status: "SENT" },
    },
    {
      name: "getIncomingRequests",
      call: () => getIncomingRequests(),
      method: "GET",
      path: "/api/v1/friend-requests/incoming",
      body: undefined,
      data: [makeFriendRequest()],
    },
    {
      name: "getSentRequests",
      call: () => getSentRequests(),
      method: "GET",
      path: "/api/v1/friend-requests/sent",
      body: undefined,
      data: [makeFriendRequest()],
    },
    {
      name: "acceptFriendRequest",
      call: () => acceptFriendRequest(11),
      method: "POST",
      path: "/api/v1/friend-requests/11/accept",
      body: undefined,
      data: null,
    },
    {
      name: "declineFriendRequest",
      call: () => declineFriendRequest(11),
      method: "POST",
      path: "/api/v1/friend-requests/11/decline",
      body: undefined,
      data: null,
    },
    {
      name: "cancelFriendRequest",
      call: () => cancelFriendRequest(11),
      method: "DELETE",
      path: "/api/v1/friend-requests/11",
      body: undefined,
      data: null,
    },
    {
      name: "getIncomingRequestCount",
      call: () => getIncomingRequestCount(),
      method: "GET",
      path: "/api/v1/friend-requests/incoming/count",
      body: undefined,
      data: { count: 2 },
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
    respondOnce(server, { message: "Already friends" }, 409);

    await expect(sendFriendRequest(5)).rejects.toMatchObject({
      response: { status: 409 },
    });
  });
});
