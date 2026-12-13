import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { act, waitFor } from "@testing-library/react-native";

import { useStaticRouteMap } from "@/hooks/useStaticRouteMap";
import { MAP_STYLES } from "@/lib/map-style";
import {
  ROUTE_IMAGE_SOURCE_ID,
  type RouteMapShape,
} from "@/lib/route-map-image";
import { makeEmptyPath, makeReadyPath } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

const STOP_A = { latitude: 52.2297, longitude: 21.0122 };
const STOP_B = { latitude: 52.2319, longitude: 21.0067 };

function shape(overrides: Partial<RouteMapShape> = {}): RouteMapShape {
  return {
    id: 300,
    stops: [STOP_A, STOP_B],
    path: makeReadyPath(),
    ...overrides,
  };
}

type ImageRequest = {
  mapStyle: {
    sources: Record<string, { data: GeoJSON.FeatureCollection }>;
    layers: unknown[];
  };
  [key: string]: unknown;
};

function lastImageRequest(): ImageRequest {
  return jest
    .mocked(StaticMapImageManager.createImage)
    .mock.calls.at(-1)![0] as unknown as ImageRequest;
}

function featureKinds(request: ImageRequest) {
  return request.mapStyle.sources[ROUTE_IMAGE_SOURCE_ID].data.features.map(
    (feature) => feature.properties?.kind,
  );
}

// Route images stay cached for 30 minutes; fake timers keep that gc timer from
// outliving the test.
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useStaticRouteMap", () => {
  it("draws the path and the stops on a map framed around them", async () => {
    const { result } = await renderHookWithProviders(() =>
      useStaticRouteMap({ route: shape(), width: 300, height: 150 }),
    );

    await waitFor(() =>
      expect(result.current.data).toBe("file:///static-map.png"),
    );
    const request = lastImageRequest();
    expect(request).toEqual(
      expect.objectContaining({
        bounds: expect.any(Array),
        width: 300,
        height: 150,
        output: "file",
        attribution: false,
      }),
    );
    expect(featureKinds(request)).toEqual(["path", "stop", "stop"]);
    expect(request.mapStyle.layers.slice(0, -2)).toEqual(
      MAP_STYLES.light.layers,
    );
  });

  it("draws only the stops while the path is not ready, using the dark style in dark mode", async () => {
    const { result } = await renderHookWithProviders(
      () =>
        useStaticRouteMap({
          route: shape({ path: makeEmptyPath("PENDING") }),
          width: 300,
          height: 150,
        }),
      { isDark: true },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const request = lastImageRequest();
    expect(featureKinds(request)).toEqual(["stop", "stop"]);
    expect(request.mapStyle.layers.slice(0, -2)).toEqual(
      MAP_STYLES.dark.layers,
    );
    expect(request.mapStyle.layers.slice(0, -2)).not.toEqual(
      MAP_STYLES.light.layers,
    );
  });

  it("centres a single stop", async () => {
    const { result } = await renderHookWithProviders(() =>
      useStaticRouteMap({
        route: shape({ stops: [STOP_A], path: makeEmptyPath() }),
        width: 100,
        height: 100,
      }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(lastImageRequest()).toEqual(
      expect.objectContaining({
        center: [STOP_A.longitude, STOP_A.latitude],
        zoom: 15,
      }),
    );
  });

  it("makes a new image when the stops change", async () => {
    const { result, rerender } = await renderHookWithProviders(
      ({ route }: { route: RouteMapShape }) =>
        useStaticRouteMap({ route, width: 100, height: 100 }),
      { initialProps: { route: shape() } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await rerender({ route: shape({ stops: [STOP_B, STOP_A] }) });

    await waitFor(() =>
      expect(StaticMapImageManager.createImage).toHaveBeenCalledTimes(2),
    );
  });

  it("does not make an image for a route without stops", async () => {
    const { result } = await renderHookWithProviders(() =>
      useStaticRouteMap({
        route: shape({ stops: [], path: makeEmptyPath() }),
        width: 100,
        height: 100,
      }),
    );

    await act(() => jest.advanceTimersByTime(1000));

    expect(result.current.fetchStatus).toBe("idle");
    expect(StaticMapImageManager.createImage).not.toHaveBeenCalled();
  });

  it("fails a forced refetch for a route without stops instead of making an empty image", async () => {
    const { result, queryClient } = await renderHookWithProviders(() =>
      useStaticRouteMap({
        route: shape({ stops: [], path: makeEmptyPath() }),
        width: 100,
        height: 100,
      }),
    );

    let refetched: Promise<unknown> = Promise.resolve();
    await act(() => {
      refetched = result.current.refetch();
    });
    await act(() => jest.advanceTimersByTime(1000)); // the one retry
    await act(() => refetched);

    const [query] = queryClient
      .getQueryCache()
      .findAll({ queryKey: ["static-route-map"] });
    expect(query.state.error).toEqual(new Error("Route image not ready"));
    expect(StaticMapImageManager.createImage).not.toHaveBeenCalled();
  });
});
