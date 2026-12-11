import {
  dismissFriendSuggestion,
  getFriendSuggestions,
} from "@/lib/api/friend-suggestions";
import { makeFriendSuggestion } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("friend suggestions API", () => {
  it("getFriendSuggestions gets the suggestions", async () => {
    const suggestions = [makeFriendSuggestion()];
    respondOnce(server, suggestions);

    const response = await getFriendSuggestions();

    expect(response.data).toEqual(suggestions);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/friend-suggestions`,
    });
  });

  it("dismissFriendSuggestion deletes the suggestion for the user", async () => {
    await dismissFriendSuggestion(8);

    expect(lastRequest(server)).toMatchObject({
      method: "DELETE",
      uri: `${API}/api/v1/friend-suggestions/8`,
    });
  });

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 404);

    await expect(dismissFriendSuggestion(8)).rejects.toMatchObject({
      response: { status: 404 },
    });
  });
});
