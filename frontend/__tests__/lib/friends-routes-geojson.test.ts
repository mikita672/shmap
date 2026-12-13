import { buildFriendsRoutes } from "@/lib/friends-routes-geojson";
import { makeEmptyPath, makeFeedRoute, makeReadyPath } from "@/test/fixtures";

describe("buildFriendsRoutes", () => {
  it("returns an empty collection without routes", () => {
    expect(buildFriendsRoutes([])).toEqual({
      type: "FeatureCollection",
      features: [],
    });
  });

  it("draws a ready route along its decoded path as a solid line", () => {
    const route = makeFeedRoute({ id: 300, path: makeReadyPath() });

    expect(buildFriendsRoutes([route]).features).toEqual([
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [21.0122, 52.2297],
            [21.0067, 52.2319],
          ],
        },
        properties: { id: 300, dashed: false },
      },
    ]);
  });

  it.each(["NONE", "PENDING", "NO_ROUTE", "UNAVAILABLE"] as const)(
    "joins the stops of a route with a %s path by a dashed line",
    (status) => {
      const route = makeFeedRoute({
        id: 301,
        path: makeEmptyPath(status),
        stops: [
          { latitude: 52.1, longitude: 21.1 },
          { latitude: 52.2, longitude: 21.2 },
          { latitude: 52.3, longitude: 21.3 },
        ],
      });

      expect(buildFriendsRoutes([route]).features).toEqual([
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [
              [21.1, 52.1],
              [21.2, 52.2],
              [21.3, 52.3],
            ],
          },
          properties: { id: 301, dashed: true },
        },
      ]);
    },
  );

  it.each([0, 1])("skips a route without a path and %i stops", (count) => {
    const route = makeFeedRoute({
      path: makeEmptyPath(),
      stops: Array.from({ length: count }, () => ({
        latitude: 52.1,
        longitude: 21.1,
      })),
    });

    expect(buildFriendsRoutes([route]).features).toEqual([]);
  });

  it("puts the newest route last so the map draws it on top", () => {
    const routes = [
      makeFeedRoute({ id: 3 }),
      makeFeedRoute({ id: 2, path: makeEmptyPath(), stops: [] }),
      makeFeedRoute({ id: 1, path: makeEmptyPath() }),
    ];

    expect(
      buildFriendsRoutes(routes).features.map((feature) => feature.properties),
    ).toEqual([
      { id: 1, dashed: true },
      { id: 3, dashed: false },
    ]);
    expect(routes.map((route) => route.id)).toEqual([3, 2, 1]);
  });
});
