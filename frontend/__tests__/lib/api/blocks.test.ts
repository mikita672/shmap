import { blockUser, getBlockedUsers, unblockUser } from "@/lib/api/blocks";
import { makeBlockedUser } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("blocks API", () => {
  it("getBlockedUsers gets the blocked users list", async () => {
    const blocked = [makeBlockedUser()];
    respondOnce(server, blocked);

    const response = await getBlockedUsers();

    expect(response.data).toEqual(blocked);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/blocks`,
    });
  });

  it("blockUser puts the user id in the path", async () => {
    await blockUser(42);

    expect(lastRequest(server)).toMatchObject({
      method: "PUT",
      uri: `${API}/api/v1/blocks/42`,
      body: undefined,
    });
  });

  it("unblockUser deletes the block", async () => {
    await unblockUser(42);

    expect(lastRequest(server)).toMatchObject({
      method: "DELETE",
      uri: `${API}/api/v1/blocks/42`,
    });
  });

  it("rejects with the server error", async () => {
    respondOnce(server, { message: "Not found" }, 404);

    await expect(unblockUser(42)).rejects.toMatchObject({
      response: { status: 404 },
    });
  });
});
