import {
  addFavorite,
  getFriends,
  muteFriend,
  removeFavorite,
  removeFriend,
  unmuteFriend,
} from "@/lib/api/friends";
import { makeFriend } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("friends API", () => {
  it("getFriends gets the friends list", async () => {
    const friends = [makeFriend()];
    respondOnce(server, friends);

    const response = await getFriends();

    expect(response.data).toEqual(friends);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/friends`,
    });
  });

  it.each([
    {
      name: "addFavorite",
      call: () => addFavorite(3),
      method: "PUT",
      path: "/api/v1/friends/3/favorite",
    },
    {
      name: "removeFavorite",
      call: () => removeFavorite(3),
      method: "DELETE",
      path: "/api/v1/friends/3/favorite",
    },
    {
      name: "muteFriend",
      call: () => muteFriend(3),
      method: "PUT",
      path: "/api/v1/friends/3/mute",
    },
    {
      name: "unmuteFriend",
      call: () => unmuteFriend(3),
      method: "DELETE",
      path: "/api/v1/friends/3/mute",
    },
    {
      name: "removeFriend",
      call: () => removeFriend(3),
      method: "DELETE",
      path: "/api/v1/friends/3",
    },
  ])(
    "$name sends $method $path without a body",
    async ({ call, method, path }) => {
      await call();

      expect(lastRequest(server)).toEqual(
        expect.objectContaining({
          method,
          uri: `${API}${path}`,
          body: undefined,
        }),
      );
    },
  );

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 404);

    await expect(removeFriend(3)).rejects.toMatchObject({
      response: { status: 404 },
    });
  });
});
