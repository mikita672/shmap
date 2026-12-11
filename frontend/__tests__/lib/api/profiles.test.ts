import {
  getMutualFriends,
  getProfileAchievements,
  getProfileFriends,
  getProfileRoutes,
  getPublicProfile,
} from "@/lib/api/profiles";
import { makeAchievement, makePublicProfile, makeUser } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("profiles API", () => {
  it.each([
    {
      name: "getPublicProfile",
      call: () => getPublicProfile("anna"),
      path: "/api/v1/profiles/anna",
      data: makePublicProfile(),
    },
    {
      name: "getProfileFriends",
      call: () => getProfileFriends("anna"),
      path: "/api/v1/profiles/anna/friends",
      data: [makeUser()],
    },
    {
      name: "getProfileAchievements",
      call: () => getProfileAchievements("anna"),
      path: "/api/v1/profiles/anna/achievements",
      data: [makeAchievement()],
    },
    {
      name: "getMutualFriends",
      call: () => getMutualFriends("anna"),
      path: "/api/v1/profiles/anna/mutual-friends",
      data: [makeUser()],
    },
    {
      name: "getProfileRoutes without a cursor",
      call: () => getProfileRoutes("anna", null),
      path: "/api/v1/profiles/anna/routes",
      data: { items: [], nextCursor: null },
    },
    {
      name: "getProfileRoutes with a cursor",
      call: () => getProfileRoutes("anna", "c2"),
      path: "/api/v1/profiles/anna/routes?cursor=c2",
      data: { items: [], nextCursor: null },
    },
  ])("$name gets $path", async ({ call, path, data }) => {
    respondOnce(server, data);

    const response = await call();

    expect(response.data).toEqual(data);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}${path}`,
    });
  });

  it.each([
    { name: "getPublicProfile", call: getPublicProfile, suffix: "" },
    { name: "getProfileFriends", call: getProfileFriends, suffix: "/friends" },
    {
      name: "getProfileAchievements",
      call: getProfileAchievements,
      suffix: "/achievements",
    },
    {
      name: "getMutualFriends",
      call: getMutualFriends,
      suffix: "/mutual-friends",
    },
    {
      name: "getProfileRoutes",
      call: (username: string) => getProfileRoutes(username, null),
      suffix: "/routes",
    },
  ])(
    "$name encodes the username as one path segment",
    async ({ call, suffix }) => {
      await call("a b/../c?d");

      expect(lastRequest(server).uri).toBe(
        `${API}/api/v1/profiles/a%20b%2F..%2Fc%3Fd${suffix}`,
      );
    },
  );

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 404);

    await expect(getPublicProfile("ghost")).rejects.toMatchObject({
      response: { status: 404 },
    });
  });
});
