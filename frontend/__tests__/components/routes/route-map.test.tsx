import { act, fireEvent, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { toast } from "sonner-native";
import type { TestInstance } from "test-renderer";

import { RouteMap, type RouteMapProps } from "@/components/routes/route-map";
import { MAP_STYLE_JSON } from "@/lib/map-style";
import { setRouteFocus, takeRouteFocus } from "@/lib/route-focus";
import type { RouteResponse } from "@/lib/types/api";
import { makePlace, makeRoute, makeRouteStop } from "@/test/fixtures";
import {
  cameraRefMethods,
  DEFAULT_CENTER,
  LocationManager,
  mapRefMethods,
  mockPosition,
} from "@/test/mocks/maplibre";
import { renderWithProviders } from "@/test/utils";
import { refocus } from "../../hooks/focus.helpers";
import { makeSuggestion } from "./routes.helpers";

jest.mock(
  "expo-router",
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("../../hooks/focus.helpers").expoRouterWithRefocus,
);

const { width, height } = Dimensions.get("window");
const sheetPosition = makeMutable(height);

const stopA = makeRouteStop({
  id: 401,
  place: makePlace({ latitude: 52.2, longitude: 21.0 }),
});
const stopB = makeRouteStop({
  id: 402,
  place: makePlace({ latitude: 52.3, longitude: 21.1 }),
});
const suggestion = makeSuggestion({
  id: 701,
  place: makePlace({ latitude: 52.4, longitude: 20.9 }),
});

function camera() {
  return screen.getByTestId("maplibre.Camera");
}

function renderMap(
  props: Partial<React.ComponentProps<typeof RouteMap>> & {
    route?: RouteResponse;
  } = {},
  isDark = false,
) {
  return renderWithProviders(
    <RouteMap
      route={makeRoute({ stops: [stopA, stopB] })}
      sheetPosition={sheetPosition}
      {...props}
    />,
    { isDark },
  );
}

describe("RouteMap", () => {
  afterEach(() => {
    // Leave no pending focus behind for the next test.
    takeRouteFocus(300);
  });

  it("shows the light map style without compass and attribution", async () => {
    await renderMap();

    const map = screen.getByTestId("maplibre.Map");
    expect(map.props.mapStyle).toBe(MAP_STYLE_JSON.light);
    expect(map.props.compass).toBe(false);
    expect(map.props.attribution).toBe(false);
  });

  it("follows the dark theme", async () => {
    await renderMap({}, true);

    expect(screen.getByTestId("maplibre.Map").props.mapStyle).toBe(
      MAP_STYLE_JSON.dark,
    );
  });

  it("starts zoomed out to the world for a route without stops", async () => {
    await renderMap({ route: makeRoute({ stops: [] }) });

    expect(camera().props.initialViewState).toEqual({ zoom: 1 });
  });

  it("starts on the only stop", async () => {
    await renderMap({ route: makeRoute({ stops: [stopB] }) });

    expect(camera().props.initialViewState).toEqual({
      center: [21.1, 52.3],
      zoom: 14,
    });
  });

  it("starts fitted to all stops, clear of the header and the sheet", async () => {
    await renderMap();

    expect(camera().props.initialViewState).toEqual({
      bounds: [21.0, 52.2, 21.1, 52.3],
      padding: { top: 88, bottom: height * 0.5 + 40, left: 40, right: 40 },
    });
  });

  it("eases to the selected stop", async () => {
    await renderMap({ selectedStopId: 402 });

    expect(cameraRefMethods.easeTo).toHaveBeenCalledTimes(1);
    expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
      center: [21.1, 52.3],
      padding: { bottom: height * 0.5 },
      duration: 800,
    });
  });

  it("does not move for an unknown or missing selection", async () => {
    const view = await renderMap({ selectedStopId: 999 });
    await view.rerender(
      <RouteMap
        route={makeRoute({ stops: [stopA, stopB] })}
        sheetPosition={sheetPosition}
      />,
    );

    expect(cameraRefMethods.easeTo).not.toHaveBeenCalled();
    expect(cameraRefMethods.fitBounds).not.toHaveBeenCalled();
    expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
  });

  it("eases to the selected suggestion and shows the suggestion pins", async () => {
    const onSelectSuggestion = jest.fn();
    await renderMap({
      suggestions: [suggestion],
      selectedSuggestionId: 701,
      onSelectSuggestion,
    });

    expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
      center: [20.9, 52.4],
      padding: { bottom: height * 0.5 },
      duration: 800,
    });
    await fireEvent.press(
      screen.getByTestId("maplibre.ViewAnnotation.suggestion-701"),
    );
    expect(onSelectSuggestion).toHaveBeenCalledWith(701);
  });

  it("does not move for a suggestion that is not in the list", async () => {
    await renderMap({ suggestions: [suggestion], selectedSuggestionId: 1 });

    expect(cameraRefMethods.easeTo).not.toHaveBeenCalled();
  });

  it("shows no suggestion pins without suggestions", async () => {
    await renderMap();

    expect(
      screen.queryByTestId(/maplibre\.ViewAnnotation\.suggestion-/),
    ).not.toBeOnTheScreen();
  });

  it("reports the pressed stop", async () => {
    const onSelectStop = jest.fn();
    await renderMap({ onSelectStop });

    await fireEvent.press(
      screen.getByTestId("maplibre.ViewAnnotation.stop-401"),
    );

    expect(onSelectStop).toHaveBeenCalledWith(401);
  });

  it("fits the stops and suggestions when the fit key changes", async () => {
    const route = makeRoute({ stops: [stopA, stopB] });
    const view = await renderMap({ route, suggestions: [suggestion] });
    expect(cameraRefMethods.fitBounds).not.toHaveBeenCalled();

    await view.rerender(
      <RouteMap
        route={route}
        sheetPosition={sheetPosition}
        suggestions={[suggestion]}
        fitKey={1}
      />,
    );

    expect(cameraRefMethods.fitBounds).toHaveBeenCalledWith(
      [20.9, 52.2, 21.1, 52.4],
      {
        padding: { top: 88, bottom: height * 0.6 + 40, left: 40, right: 40 },
        duration: 800,
      },
    );
  });

  it("fits only the stops when there are no suggestions", async () => {
    await renderMap({ fitKey: 1 });

    expect(cameraRefMethods.fitBounds).toHaveBeenCalledWith(
      [21.0, 52.2, 21.1, 52.3],
      expect.objectContaining({ duration: 800 }),
    );
  });

  it("eases to a single point instead of fitting it", async () => {
    await renderMap({
      route: makeRoute({ stops: [] }),
      suggestions: [suggestion],
      fitKey: 1,
    });

    expect(cameraRefMethods.fitBounds).not.toHaveBeenCalled();
    expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
      center: [20.9, 52.4],
      zoom: 14,
      padding: { bottom: height * 0.6 },
      duration: 800,
    });
  });

  it("has nothing to fit on an empty route without suggestions", async () => {
    await renderMap({
      route: makeRoute({ stops: [] }),
      suggestions: [],
      fitKey: 1,
    });

    expect(cameraRefMethods.fitBounds).not.toHaveBeenCalled();
    expect(cameraRefMethods.easeTo).not.toHaveBeenCalled();
  });

  it("starts on a place that was just added to this route, without moving", async () => {
    setRouteFocus(300, [21.05, 52.25]);

    await renderMap();

    expect(camera().props.initialViewState).toEqual({
      center: [21.05, 52.25],
      zoom: 14,
      padding: { bottom: height * 0.5 },
    });
    expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
    expect(takeRouteFocus(300)).toBeNull();
  });

  it("flies to a place added while the route was open, once", async () => {
    await renderMap();
    setRouteFocus(300, [21.05, 52.25]);

    await refocus();
    await refocus();

    expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
    expect(cameraRefMethods.flyTo).toHaveBeenCalledWith({
      center: [21.05, 52.25],
      zoom: 14,
      padding: { bottom: height * 0.5 },
      duration: 800,
    });
    expect(takeRouteFocus(300)).toBeNull();
  });

  it("flies back to the place it started on when it's added again", async () => {
    setRouteFocus(300, [21.05, 52.25]);
    await renderMap();

    setRouteFocus(300, [21.05, 52.25]);
    await refocus();

    expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
  });

  it("ignores a focus meant for another route", async () => {
    setRouteFocus(999, [21.05, 52.25]);

    await renderMap();

    expect(camera().props.initialViewState).toHaveProperty("bounds");
    expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
    expect(takeRouteFocus(999)).toEqual([21.05, 52.25]);
  });

  it("turns the compass icon with the map", async () => {
    await renderMap();
    const map = screen.getByTestId("maplibre.Map");
    const icon = () =>
      screen.getByTestId("route-compass").children[0] as TestInstance;

    await act(async () => {
      map.props.onRegionIsChanging({
        nativeEvent: { bearing: 90, center: DEFAULT_CENTER },
      });
    });
    expect(icon()).toHaveStyle({ transform: [{ rotate: "-135deg" }] });

    await act(async () => {
      map.props.onRegionDidChange({
        nativeEvent: { bearing: 180, center: DEFAULT_CENTER },
      });
    });
    expect(icon()).toHaveStyle({ transform: [{ rotate: "-225deg" }] });
  });

  it("adds your location after the route line, so it's drawn on top", async () => {
    const view = await renderMap({ locationEnabled: true });

    const order = view.container
      .queryAll((node) => /^maplibre\./.test(String(node.props.testID)))
      .map((node) => node.props.testID);
    expect(order.indexOf("maplibre.UserLocation")).toBeGreaterThan(
      order.indexOf("maplibre.Layer.route-path-line"),
    );
  });

  it("turns the map back to north around the middle of its visible part", async () => {
    mapRefMethods.unproject.mockResolvedValue([21.05, 52.25]);
    await renderMap({ sheetPosition: makeMutable(600) });

    await fireEvent.press(screen.getByTestId("route-compass"));

    expect(mapRefMethods.unproject).toHaveBeenCalledWith([
      width / 2,
      (88 + 600) / 2,
    ]);
    expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
      center: [21.05, 52.25],
      bearing: 0,
      padding: { top: 88, bottom: height - 600 },
      duration: 400,
    });
  });

  it("rounds the padding, so tapping the compass again doesn't move the map", async () => {
    await renderMap({ sheetPosition: makeMutable(600.4) });

    await fireEvent.press(screen.getByTestId("route-compass"));

    expect(mapRefMethods.unproject).toHaveBeenCalledWith([width / 2, 344]);
    expect(cameraRefMethods.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ padding: { top: 88, bottom: height - 600 } }),
    );
  });

  describe("my-location button", () => {
    const button = () => screen.getByTestId("route-my-location");
    const pass = (ms: number) =>
      act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });

    // The press ends only with the search and the flight, so tests await it at the end.
    async function startPress() {
      const press = fireEvent.press(button());
      await jest.advanceTimersByTimeAsync(0);
      return { press };
    }

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("flies to you, into the part of the map above the sheet at that moment", async () => {
      LocationManager.getCurrentPosition.mockResolvedValue(
        mockPosition(21.05, 52.25),
      );
      const position = makeMutable(600);
      await renderMap({ locationEnabled: true, sheetPosition: position });
      position.set(400);

      const { press } = await startPress();
      await pass(3_000);
      await press;

      expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
      expect(cameraRefMethods.flyTo).toHaveBeenCalledWith({
        center: [21.05, 52.25],
        zoom: 15,
        padding: { top: 88, bottom: height - 400 },
        duration: expect.any(Number),
      });
    });

    it("looks for you when no position is known, and flies as soon as one arrives", async () => {
      LocationManager.getCurrentPosition.mockResolvedValue(undefined);
      await renderMap({ locationEnabled: true });

      const { press } = await startPress();
      await pass(4_000);
      expect(button()).toBeDisabled();
      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();

      await act(async () =>
        LocationManager.addListener.mock.calls.forEach(([listener]) =>
          listener(mockPosition(21.05, 52.25)),
        ),
      );
      await pass(3_000);
      await press;

      expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
      expect(cameraRefMethods.flyTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [21.05, 52.25], zoom: 15 }),
      );
      expect(toast.error).not.toHaveBeenCalled();
      expect(button()).toBeEnabled();
    });

    it("says so when it can't find you within 5 seconds, and stays where it is", async () => {
      LocationManager.getCurrentPosition.mockResolvedValue(undefined);
      await renderMap({ locationEnabled: true });

      const { press } = await startPress();
      await pass(4_999);
      expect(toast.error).not.toHaveBeenCalled();
      await pass(1);
      await press;

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't find your location. Check that location is turned on.",
      );
      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
      expect(button()).toBeEnabled();
    });

    describe("when you change your mind", () => {
      type View = Awaited<ReturnType<typeof renderMap>>;
      const route = makeRoute({ stops: [stopA, stopB] });
      const change = (view: View, props: Partial<RouteMapProps>) =>
        view.rerender(
          <RouteMap
            route={route}
            sheetPosition={sheetPosition}
            suggestions={[suggestion]}
            locationEnabled
            {...props}
          />,
        );
      const moveMap = (userInteraction: boolean) =>
        act(async () =>
          screen.getByTestId("maplibre.Map").props.onRegionWillChange({
            nativeEvent: { userInteraction },
          }),
        );
      const sendPosition = () =>
        act(async () =>
          LocationManager.addListener.mock.calls.forEach(([listener]) =>
            listener(mockPosition(21.05, 52.25)),
          ),
        );
      const renderButton = () =>
        renderMap({ route, suggestions: [suggestion], locationEnabled: true });

      it.each<[string, (view: View) => Promise<unknown>]>([
        ["moving the map", () => moveMap(true)],
        [
          "the compass",
          () => fireEvent.press(screen.getByTestId("route-compass")),
        ],
        ["opening a stop", (view) => change(view, { selectedStopId: 402 })],
        [
          "opening a suggestion",
          (view) => change(view, { selectedSuggestionId: 701 }),
        ],
        ["showing all suggestions", (view) => change(view, { fitKey: 1 })],
      ])("%s ends the search at once, without a message", async (_, doIt) => {
        LocationManager.getCurrentPosition.mockResolvedValue(undefined);
        const view = await renderButton();
        const { press } = await startPress();
        await pass(1_000);
        expect(button()).toBeDisabled();

        await doIt(view);
        await pass(0);
        expect(button()).toBeEnabled();
        await press;

        await sendPosition();
        await pass(10_000);
        expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
      });

      it("leaving the route ends the search without a message", async () => {
        LocationManager.getCurrentPosition.mockResolvedValue(undefined);
        const view = await renderButton();
        const { press } = await startPress();

        await view.unmount();
        await press;
        await jest.advanceTimersByTimeAsync(10_000);

        expect(toast.error).not.toHaveBeenCalled();
      });

      it("opening a stop during the flight stops the spinner at once", async () => {
        const view = await renderButton();
        const { press } = await startPress();
        await pass(100);
        expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
        expect(button()).toBeDisabled();

        await change(view, { selectedStopId: 402 });
        await pass(0);
        expect(button()).toBeEnabled();
        await press;

        expect(cameraRefMethods.easeTo).toHaveBeenCalledTimes(1);
      });

      it("keeps looking while the app itself moves the map", async () => {
        LocationManager.getCurrentPosition.mockResolvedValue(undefined);
        await renderButton();
        const { press } = await startPress();

        await moveMap(false);
        await sendPosition();
        await pass(3_000);
        await press;

        expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
      });
    });

    it("isn't there without the permission", async () => {
      await renderMap();

      expect(screen.queryByTestId("route-my-location")).not.toBeOnTheScreen();
      expect(screen.getByTestId("route-compass")).toBeOnTheScreen();
      expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
    });
  });
});
