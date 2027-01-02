import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import {
  ROUTE_IMAGE_LINE_LAYER_ID,
  ROUTE_IMAGE_SOURCE_ID,
  ROUTE_IMAGE_STOPS_LAYER_ID,
  buildRouteImageStyle,
  getRouteImageCamera,
  toRouteMapShape,
} from "@/lib/route-map-image";
import {
  makePlace,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
} from "@/test/fixtures";

describe("toRouteMapShape", () => {
  it("keeps the id, path and stop coordinates of a route", () => {
    const path = makeReadyPath();
    const route = makeRoute({
      id: 301,
      path,
      stops: [
        makeRouteStop({
          place: makePlace({ latitude: 52.1, longitude: 21.1 }),
        }),
        makeRouteStop({
          place: makePlace({ latitude: 52.2, longitude: 21.2 }),
        }),
      ],
    });

    expect(toRouteMapShape(route)).toEqual({
      id: 301,
      path,
      stops: [
        { latitude: 52.1, longitude: 21.1 },
        { latitude: 52.2, longitude: 21.2 },
      ],
    });
  });

  it("returns no stops for an empty route", () => {
    expect(toRouteMapShape(makeRoute({ stops: [] })).stops).toEqual([]);
  });
});

describe("getRouteImageCamera", () => {
  it("returns null without stops", () => {
    expect(getRouteImageCamera([])).toBeNull();
  });

  it("centers on a single stop at street zoom", () => {
    expect(
      getRouteImageCamera([{ latitude: 52.2297, longitude: 21.0122 }]),
    ).toEqual({
      center: [21.0122, 52.2297],
      zoom: 15,
    });
  });

  it("fits all stops with 20% padding on each side", () => {
    const camera = getRouteImageCamera([
      { latitude: 52.2, longitude: 21.0 },
      { latitude: 52.25, longitude: 21.05 },
      { latitude: 52.22, longitude: 21.1 },
    ]);
    if (!camera || !("bounds" in camera)) throw new Error("expected bounds");

    const [west, south, east, north] = camera.bounds;
    // Longitude span 0.1 → 0.14 wide around 21.05; latitude span 0.05 → 0.07 around 52.225.
    expect(west).toBeCloseTo(20.98, 10);
    expect(east).toBeCloseTo(21.12, 10);
    expect(south).toBeCloseTo(52.19, 10);
    expect(north).toBeCloseTo(52.26, 10);
  });

  it("keeps a minimum span for stops at the same spot", () => {
    const camera = getRouteImageCamera([
      { latitude: 52.2297, longitude: 21.0122 },
      { latitude: 52.2297, longitude: 21.0122 },
    ]);
    if (!camera || !("bounds" in camera)) throw new Error("expected bounds");

    const [west, south, east, north] = camera.bounds;
    expect(east - west).toBeCloseTo(0.004 * 1.4, 10);
    expect(north - south).toBeCloseTo(0.004 * 1.4, 10);
    expect((west + east) / 2).toBeCloseTo(21.0122, 10);
    expect((south + north) / 2).toBeCloseTo(52.2297, 10);
  });
});

describe("buildRouteImageStyle", () => {
  const base: StyleSpecification = {
    version: 8,
    sources: {
      openmaptiles: { type: "vector", url: "https://tiles.test/planet" },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": "#fff" },
      },
    ],
  };
  const stops = [
    { latitude: 52.1, longitude: 21.1 },
    { latitude: 52.2, longitude: 21.2 },
  ];
  const line: GeoJSON.LineString = {
    type: "LineString",
    coordinates: [
      [21.1, 52.1],
      [21.15, 52.15],
      [21.2, 52.2],
    ],
  };

  it("adds the path and the stops as one GeoJSON source", () => {
    const style = buildRouteImageStyle(base, { line, stops });

    expect(style.sources).toEqual({
      openmaptiles: base.sources.openmaptiles,
      [ROUTE_IMAGE_SOURCE_ID]: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            { type: "Feature", properties: { kind: "path" }, geometry: line },
            {
              type: "Feature",
              properties: { kind: "stop" },
              geometry: { type: "Point", coordinates: [21.1, 52.1] },
            },
            {
              type: "Feature",
              properties: { kind: "stop" },
              geometry: { type: "Point", coordinates: [21.2, 52.2] },
            },
          ],
        },
      },
    });
  });

  it("draws the path line under the stop circles, above the base layers", () => {
    const style = buildRouteImageStyle(base, { line, stops });

    expect(style.layers).toEqual([
      base.layers[0],
      {
        id: ROUTE_IMAGE_LINE_LAYER_ID,
        type: "line",
        source: ROUTE_IMAGE_SOURCE_ID,
        filter: ["==", ["get", "kind"], "path"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "hsl(25.82, 72.69%, 44.51%)", "line-width": 4 },
      },
      {
        id: ROUTE_IMAGE_STOPS_LAYER_ID,
        type: "circle",
        source: ROUTE_IMAGE_SOURCE_ID,
        filter: ["==", ["get", "kind"], "stop"],
        paint: {
          "circle-radius": 3,
          "circle-color": "hsl(43, 81%, 88%)",
          "circle-stroke-width": 3,
          "circle-stroke-color": "hsl(25.82, 72.69%, 44.51%)",
        },
      },
    ]);
  });

  it("adds only the stops when there is no path yet", () => {
    const style = buildRouteImageStyle(base, { line: null, stops });
    const source = style.sources[ROUTE_IMAGE_SOURCE_ID] as {
      data: GeoJSON.FeatureCollection;
    };

    expect(
      source.data.features.map((feature) => feature.properties?.kind),
    ).toEqual(["stop", "stop"]);
  });

  it("keeps the rest of the base style and leaves it unchanged", () => {
    const copy = structuredClone(base);

    const style = buildRouteImageStyle(base, { line, stops: [] });

    expect(style.version).toBe(8);
    expect(base).toEqual(copy);
  });
});
