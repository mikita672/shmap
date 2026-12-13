import { getFriendActivity } from "@/lib/api/friend-activity";
import { makeFriendActivity } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const server = installFakeApiServer();

describe("friend activity API", () => {
  it("getFriendActivity gets the activity list", async () => {
    const activity = [makeFriendActivity()];
    respondOnce(server, activity);

    const response = await getFriendActivity();

    expect(response.data).toEqual(activity);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: "https://api.shmap.test/api/v1/friend-activity",
    });
  });

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 500);

    await expect(getFriendActivity()).rejects.toMatchObject({
      response: { status: 500 },
    });
  });
});
