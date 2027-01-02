import { act, screen } from "@testing-library/react-native";

import { FriendsRoutesLayer } from "@/components/map/friends-routes-layer";
import { makeEmptyPath, makeFeedRoute } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

const source = () =>
  screen.getByTestId("maplibre.GeoJSONSource.friends-routes");
const layer = (id: string) => screen.getByTestId(`maplibre.Layer.${id}`);

/** A press on the routes source, as MapLibre reports it: the features under the finger. */
function pressEvent(
  features: { properties?: Record<string, unknown> | null }[],
) {
  return {
    stopPropagation: jest.fn(),
    nativeEvent: { features },
  };
}

const newest = makeFeedRoute({ id: 1, name: "Newest" });
const dashed = makeFeedRoute({
  id: 2,
  name: "Planned only",
  path: makeEmptyPath("UNAVAILABLE"),
});
const oldest = makeFeedRoute({ id: 3, name: "Oldest" });

describe("FriendsRoutesLayer", () => {
  it("draws ready routes as solid lines and routes without a path as dashed lines", async () => {
    await renderWithProviders(
      <FriendsRoutesLayer
        routes={[newest, dashed]}
        selectedRouteId={null}
        onPressRoute={jest.fn()}
      />,
    );

    const data = source().props.data as GeoJSON.FeatureCollection;
    // The newest route is drawn last, so it ends up on top.
    expect(data.features.map((feature) => feature.properties)).toEqual([
      { id: 2, dashed: true },
      { id: 1, dashed: false },
    ]);
    expect(data.features[0].geometry).toEqual({
      type: "LineString",
      coordinates: [
        [21.0122, 52.2297],
        [21.0067, 52.2319],
      ],
    });
    expect(layer("friends-routes-casing").props.filter).toEqual([
      "==",
      ["get", "dashed"],
      false,
    ]);
    expect(layer("friends-routes-line").props.filter).toEqual([
      "==",
      ["get", "dashed"],
      false,
    ]);
    expect(layer("friends-routes-dashed").props.filter).toEqual([
      "==",
      ["get", "dashed"],
      true,
    ]);
    expect(layer("friends-routes-dashed").props.paint).toMatchObject({
      "line-dasharray": [1.6, 1.6],
    });
  });

  it("highlights nothing when no route is selected", async () => {
    await renderWithProviders(
      <FriendsRoutesLayer
        routes={[newest]}
        selectedRouteId={null}
        onPressRoute={jest.fn()}
      />,
    );

    expect(layer("friends-routes-selected").props.filter).toEqual([
      "==",
      ["get", "id"],
      -1,
    ]);
    expect(layer("friends-routes-selected-casing").props.filter).toEqual([
      "==",
      ["get", "id"],
      -1,
    ]);
  });

  it("highlights the selected route", async () => {
    await renderWithProviders(
      <FriendsRoutesLayer
        routes={[newest, oldest]}
        selectedRouteId={3}
        onPressRoute={jest.fn()}
      />,
    );

    expect(layer("friends-routes-selected").props.filter).toEqual([
      "==",
      ["get", "id"],
      3,
    ]);
    expect(layer("friends-routes-selected-casing").props.filter).toEqual([
      "==",
      ["get", "id"],
      3,
    ]);
  });

  it.each([
    [false, "hsl(93.1, 15.03%, 37.84%)", "hsl(22.74, 65.52%, 28.43%)"],
    [true, "hsl(74, 22%, 62%)", "hsl(30, 34%, 58%)"],
  ])(
    "uses the theme colors (dark: %s)",
    async (isDark, lineColor, selectedColor) => {
      await renderWithProviders(
        <FriendsRoutesLayer
          routes={[newest]}
          selectedRouteId={1}
          onPressRoute={jest.fn()}
        />,
        { isDark },
      );

      expect(layer("friends-routes-line").props.paint).toEqual({
        "line-color": lineColor,
        "line-width": 5,
      });
      expect(layer("friends-routes-dashed").props.paint).toMatchObject({
        "line-color": lineColor,
      });
      expect(layer("friends-routes-selected").props.paint).toEqual({
        "line-color": selectedColor,
        "line-width": 7,
      });
      expect(layer("friends-routes-casing").props.paint).toMatchObject({
        "line-color": "hsl(52, 93%, 93%)",
      });
    },
  );

  it("reports the top-most route under the finger and keeps the press from reaching the map", async () => {
    const onPressRoute = jest.fn();
    await renderWithProviders(
      <FriendsRoutesLayer
        routes={[newest, dashed, oldest]}
        selectedRouteId={null}
        onPressRoute={onPressRoute}
      />,
    );

    const event = pressEvent([
      { properties: { id: 3, dashed: false } },
      { properties: { id: 1, dashed: false } },
      { properties: { id: 2, dashed: true } },
    ]);
    await act(() => source().props.onPress(event));

    expect(event.stopPropagation).toHaveBeenCalled();
    expect(onPressRoute).toHaveBeenCalledTimes(1);
    expect(onPressRoute).toHaveBeenCalledWith(1);
  });

  it("ignores features that are not friends' routes", async () => {
    const onPressRoute = jest.fn();
    await renderWithProviders(
      <FriendsRoutesLayer
        routes={[newest]}
        selectedRouteId={null}
        onPressRoute={onPressRoute}
      />,
    );

    const event = pressEvent([
      { properties: null },
      { properties: { id: 99 } },
      {},
    ]);
    await act(() => source().props.onPress(event));

    expect(event.stopPropagation).toHaveBeenCalled();
    expect(onPressRoute).not.toHaveBeenCalled();
  });
});
