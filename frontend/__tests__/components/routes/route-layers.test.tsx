import { fireEvent, screen } from "@testing-library/react-native";

import { RouteLayers } from "@/components/routes/route-layers";
import type { RoutePathResponse } from "@/lib/types/api";
import { ThemeContext } from "@/providers/ThemeProvider";
import {
  makeEmptyPath,
  makePlace,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
} from "@/test/fixtures";
import { createThemeValue, renderWithProviders } from "@/test/utils";

const stops = [
  makeRouteStop({
    id: 401,
    place: makePlace({ latitude: 52.2297, longitude: 21.0122 }),
  }),
  makeRouteStop({
    id: 402,
    place: makePlace({ latitude: 52.2319, longitude: 21.0067 }),
  }),
];

describe("RouteLayers", () => {
  it("numbers the stops in order at their places", async () => {
    await renderWithProviders(<RouteLayers route={makeRoute({ stops })} />);

    const first = screen.getByTestId("maplibre.ViewAnnotation.stop-401");
    const second = screen.getByTestId("maplibre.ViewAnnotation.stop-402");
    expect(first.props.lngLat).toEqual([21.0122, 52.2297]);
    expect(second.props.lngLat).toEqual([21.0067, 52.2319]);
    expect(first.props.anchor).toBe("center");
    expect(first).toHaveTextContent("1");
    expect(second).toHaveTextContent("2");
    expect(first.props.onPress).toBeUndefined();
  });

  it("enlarges the selected stop's pin", async () => {
    await renderWithProviders(
      <RouteLayers route={makeRoute({ stops })} selectedStopId={402} />,
    );

    expect(screen.getByText("2").props.className).toContain("text-base");
    expect(screen.getByText("1").props.className).toContain("text-[13px]");
  });

  it("reports the pressed stop", async () => {
    const onPressStop = jest.fn();
    await renderWithProviders(
      <RouteLayers route={makeRoute({ stops })} onPressStop={onPressStop} />,
    );

    await fireEvent.press(
      screen.getByTestId("maplibre.ViewAnnotation.stop-402"),
    );

    expect(onPressStop).toHaveBeenCalledWith(402);
  });

  it("mounts the pins again when the theme changes", async () => {
    const onPressStop = jest.fn();
    const inTheme = (isDark: boolean) => (
      <ThemeContext.Provider value={createThemeValue({ isDark })}>
        <RouteLayers route={makeRoute({ stops })} onPressStop={onPressStop} />
      </ThemeContext.Provider>
    );
    const { rerender } = await renderWithProviders(inTheme(false));
    const lightPin = screen.getByTestId("maplibre.ViewAnnotation.stop-401");

    await rerender(inTheme(false));
    expect(screen.getByTestId("maplibre.ViewAnnotation.stop-401")).toBe(
      lightPin,
    );

    await rerender(inTheme(true));
    const darkPin = screen.getByTestId("maplibre.ViewAnnotation.stop-401");
    expect(darkPin).not.toBe(lightPin);
    expect(lightPin).not.toBeOnTheScreen();

    await fireEvent.press(darkPin);
    expect(onPressStop).toHaveBeenCalledWith(401);
  });

  it("draws a ready path as a line with a casing below the pins", async () => {
    await renderWithProviders(
      <RouteLayers route={makeRoute({ stops, path: makeReadyPath() })} />,
    );

    expect(
      screen.getByTestId("maplibre.GeoJSONSource.route-path").props.data,
    ).toEqual({
      type: "LineString",
      coordinates: [
        [21.0122, 52.2297],
        [21.0067, 52.2319],
      ],
    });
    const casing = screen.getByTestId("maplibre.Layer.route-path-casing");
    const line = screen.getByTestId("maplibre.Layer.route-path-line");
    expect(casing.props).toMatchObject({
      type: "line",
      beforeId: "org.maplibre.annotations.points",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "hsl(52, 93%, 93%)",
        "line-width": 9,
        "line-opacity": 0.55,
      },
    });
    expect(line.props).toMatchObject({
      type: "line",
      beforeId: "org.maplibre.annotations.points",
      paint: { "line-color": "hsl(25.82, 72.69%, 44.51%)", "line-width": 5 },
    });
  });

  it.each(["NONE", "PENDING", "NO_ROUTE", "UNAVAILABLE"] as const)(
    "draws no path while it is %s",
    async (status) => {
      await renderWithProviders(
        <RouteLayers
          route={makeRoute({ stops, path: makeEmptyPath(status) })}
        />,
      );

      expect(
        screen.getByTestId("maplibre.GeoJSONSource.route-path").props.data,
      ).toEqual({ type: "FeatureCollection", features: [] });
    },
  );

  it("keeps the line's layers mounted while the path changes", async () => {
    const withPath = (path: RoutePathResponse) => (
      <RouteLayers route={makeRoute({ stops, path })} />
    );
    const line = () => screen.getByTestId("maplibre.Layer.route-path-line");
    const { rerender } = await renderWithProviders(withPath(makeReadyPath()));
    const mountedLine = line();

    await rerender(withPath(makeEmptyPath("PENDING")));
    expect(line()).toBe(mountedLine);

    await rerender(withPath(makeReadyPath()));
    expect(line()).toBe(mountedLine);
  });
});
