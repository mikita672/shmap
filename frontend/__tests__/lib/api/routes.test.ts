import {
  addRouteStop,
  completeRoute,
  createRoute,
  deleteRoute,
  getChatRoutes,
  getRoute,
  getRouteSuggestions,
  removeRouteStop,
  reopenRoute,
  reorderRouteStops,
  retryRoutePath,
  setRouteInterests,
  suggestRoutePlaces,
  updateRoute,
} from "@/lib/api/routes";
import { makePlace, makeRoute, makeRouteSummary } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("routes API", () => {
  it.each([
    {
      name: "getChatRoutes",
      call: () => getChatRoutes(7),
      method: "GET",
      path: "/api/v1/chats/7/routes",
      body: undefined,
      data: [makeRouteSummary()],
    },
    {
      name: "createRoute",
      call: () =>
        createRoute(7, {
          name: "Old town",
          travelMode: "WALKING",
          message: "Let's go",
        }),
      method: "POST",
      path: "/api/v1/chats/7/routes",
      body: { name: "Old town", travelMode: "WALKING", message: "Let's go" },
      data: makeRoute(),
    },
    {
      name: "createRoute with a clientId",
      call: () => createRoute(7, { name: "Old town", clientId: "key-1" }),
      method: "POST",
      path: "/api/v1/chats/7/routes",
      body: { name: "Old town", clientId: "key-1" },
      data: makeRoute(),
    },
    {
      name: "getRoute",
      call: () => getRoute(30),
      method: "GET",
      path: "/api/v1/routes/30",
      body: undefined,
      data: makeRoute(),
    },
    {
      name: "updateRoute",
      call: () => updateRoute(30, { travelMode: "DRIVING" }),
      method: "PATCH",
      path: "/api/v1/routes/30",
      body: { travelMode: "DRIVING" },
      data: makeRoute(),
    },
    {
      name: "deleteRoute",
      call: () => deleteRoute(30),
      method: "DELETE",
      path: "/api/v1/routes/30",
      body: undefined,
      data: null,
    },
    {
      name: "addRouteStop",
      call: () => addRouteStop(30, makePlace()),
      method: "POST",
      path: "/api/v1/routes/30/stops",
      body: { place: makePlace() },
      data: makeRoute(),
    },
    {
      name: "addRouteStop with a clientId",
      call: () => addRouteStop(30, makePlace(), "key-1"),
      method: "POST",
      path: "/api/v1/routes/30/stops",
      body: { place: makePlace(), clientId: "key-1" },
      data: makeRoute(),
    },
    {
      name: "removeRouteStop",
      call: () => removeRouteStop(30, 4),
      method: "DELETE",
      path: "/api/v1/routes/30/stops/4",
      body: undefined,
      data: makeRoute(),
    },
    {
      name: "reorderRouteStops",
      call: () => reorderRouteStops(30, [3, 1, 2]),
      method: "PUT",
      path: "/api/v1/routes/30/stops/order",
      body: { stopIds: [3, 1, 2] },
      data: makeRoute(),
    },
    {
      name: "retryRoutePath",
      call: () => retryRoutePath(30),
      method: "PUT",
      path: "/api/v1/routes/30/path",
      body: undefined,
      data: makeRoute(),
    },
    {
      name: "completeRoute",
      call: () =>
        completeRoute(30, {
          finishedOn: "2026-01-14",
          participantIds: [1, 2],
          visibility: "FRIENDS",
        }),
      method: "PUT",
      path: "/api/v1/routes/30/completion",
      body: {
        finishedOn: "2026-01-14",
        participantIds: [1, 2],
        visibility: "FRIENDS",
      },
      data: makeRoute(),
    },
    {
      name: "reopenRoute",
      call: () => reopenRoute(30),
      method: "DELETE",
      path: "/api/v1/routes/30/completion",
      body: undefined,
      data: makeRoute(),
    },
    {
      name: "setRouteInterests",
      call: () => setRouteInterests(30, ["MUSEUMS", "CAFES"]),
      method: "PUT",
      path: "/api/v1/routes/30/interests",
      body: { categories: ["MUSEUMS", "CAFES"] },
      data: makeRoute(),
    },
    {
      name: "getRouteSuggestions",
      call: () => getRouteSuggestions(30),
      method: "GET",
      path: "/api/v1/routes/30/suggestions",
      body: undefined,
      data: { suggestions: [] },
    },
  ])(
    "$name sends $method $path with the default timeout",
    async ({ call, method, path, body, data }) => {
      respondOnce(server, data);

      const response = await call();

      expect(response.data).toEqual(data);
      expect(lastRequest(server)).toEqual(
        expect.objectContaining({
          method,
          uri: `${API}${path}`,
          body,
          timeout: 15_000,
        }),
      );
    },
  );

  it("suggestRoutePlaces posts the request with a 45 s timeout for the AI planner", async () => {
    const suggestions = { suggestions: [] };
    respondOnce(server, suggestions);

    const response = await suggestRoutePlaces(30, {
      note: "coffee",
      near: { latitude: 52.2, longitude: 21 },
    });

    expect(response.data).toEqual(suggestions);
    expect(lastRequest(server)).toEqual(
      expect.objectContaining({
        method: "POST",
        uri: `${API}/api/v1/routes/30/suggestions`,
        body: { note: "coffee", near: { latitude: 52.2, longitude: 21 } },
        timeout: 45_000,
      }),
    );
  });

  it("rejects with the server error", async () => {
    respondOnce(server, { message: "Route is finished" }, 409);

    await expect(addRouteStop(30, makePlace())).rejects.toMatchObject({
      response: { status: 409 },
    });
  });
});
