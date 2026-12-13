import { registerPushToken } from "@/lib/api/push-tokens";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const server = installFakeApiServer();

describe("push tokens API", () => {
  it("registerPushToken puts the Expo push token", async () => {
    await registerPushToken("ExponentPushToken[abc]");

    expect(lastRequest(server)).toMatchObject({
      method: "PUT",
      uri: "https://api.shmap.test/api/v1/push-tokens",
      body: { token: "ExponentPushToken[abc]" },
    });
  });

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 400);

    await expect(registerPushToken("bad")).rejects.toMatchObject({
      response: { status: 400 },
    });
  });
});
