import { getFeed, getFeedMap } from "@/lib/api/feed";
import { makeFeedRoute } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("feed API", () => {
  it("getFeed gets the first page without a cursor", async () => {
    const page = { items: [makeFeedRoute()], nextCursor: "abc" };
    respondOnce(server, page);

    const response = await getFeed(null);

    expect(response.data).toEqual(page);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/feed`,
    });
  });

  it("getFeed sends the cursor of the next page", async () => {
    await getFeed("next/page=");

    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/feed?cursor=next%2Fpage%3D`,
    });
  });

  it("getFeedMap gets the map routes", async () => {
    const map = { routes: [] };
    respondOnce(server, map);

    const response = await getFeedMap();

    expect(response.data).toEqual(map);
    expect(lastRequest(server)).toMatchObject({
      method: "GET",
      uri: `${API}/api/v1/feed/map`,
    });
  });

  it("rejects with the server error", async () => {
    respondOnce(server, {}, 500);

    await expect(getFeed(null)).rejects.toMatchObject({
      response: { status: 500 },
    });
  });
});
