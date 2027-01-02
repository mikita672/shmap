import React, { createRef } from "react";
import { Keyboard, Text } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { PlaceMap, type PlaceMapHandle } from "@/components/place-map";
import {
  reverseGeocode,
  searchPlaces,
  type PhotonFeature,
  type PlaceDetails,
} from "@/lib/api/geocoding";
import { getMe } from "@/lib/api/users";
import { MAP_DATA_CREDIT } from "@/lib/map-credits";
import { MAP_STYLE_JSON } from "@/lib/map-style";
import { axiosResponse, makeProfile } from "@/test/fixtures";
import {
  cameraRefMethods,
  DEFAULT_CENTER,
  LocationManager,
  mapRefMethods,
  mockPosition,
} from "@/test/mocks/maplibre";
import { getAnimatedStyle, renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/geocoding", () => ({
  ...jest.requireActual("@/lib/api/geocoding"),
  searchPlaces: jest.fn(),
  reverseGeocode: jest.fn(),
}));
jest.mock("@/lib/api/users");

type Props = React.ComponentProps<typeof PlaceMap>;

const cafe: PlaceDetails = {
  id: "N1",
  name: "Cafe Nowy Swiat",
  displayName: "Nowy Świat 1, Warszawa",
  category: "Café",
  osmKey: "amenity",
  osmValue: "cafe",
  street: "Nowy Świat",
  housenumber: "1",
  city: "Warszawa",
  latitude: 52.23,
  longitude: 21.02,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function feature(name: string, coordinates: [number, number]): PhotonFeature {
  return {
    geometry: { coordinates },
    properties: {
      osm_id: 5,
      osm_type: "N",
      osm_key: "tourism",
      osm_value: "museum",
      name,
    },
  };
}

/** Lets pending promises (permission request, positions, queries) settle. */
async function flush(ms = 10) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function renderMap(props: Props = {}) {
  const view = await renderWithProviders(<PlaceMap {...props} />, {
    gestureRoot: true,
  });
  await flush();
  return view;
}

const map = () => screen.getByTestId("map-view");
const camera = () => screen.queryByTestId("maplibre.Camera");
/** How the camera follows the user: "default", "heading" or undefined (not following). */
const tracking = () => camera()!.props.trackUserLocation;
const pin = () =>
  screen.queryByTestId("maplibre.ViewAnnotation.selected-place");
const myLocation = () =>
  screen.getByRole("button", { name: "Go to my location" });
const compass = () =>
  screen.getByRole("button", { name: "Reset compass to north" });
const closeSheet = () =>
  screen.getByRole("button", { name: "Dismiss place details" });
const creditFrame = () =>
  screen.getByRole("link", { name: `Map data ${MAP_DATA_CREDIT}` }).parent!
    .parent!;
const searchInput = () => screen.getByPlaceholderText("Search places...");

async function pressMap(lon: number, lat: number) {
  await act(async () => {
    map().props.onPress({ nativeEvent: { lngLat: [lon, lat] } });
  });
  await flush();
}

async function regionWillChange(userInteraction: boolean) {
  await act(async () => {
    map().props.onRegionWillChange({ nativeEvent: { userInteraction } });
  });
}

/**
 * Taps "Go to my location" without waiting for the move: the press handler waits for the
 * whole fly-to animation. Pressability's onClick calls onPress like a tap does.
 */
async function tapMyLocation() {
  const button: TestInstance = myLocation();
  await act(async () => {
    button.props.onClick({
      currentTarget: button,
      target: button,
      nativeEvent: {},
    });
  });
}

describe("PlaceMap", () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
    jest.mocked(searchPlaces).mockResolvedValue([]);
    jest.mocked(reverseGeocode).mockResolvedValue(cafe);
  });

  describe("location permission", () => {
    it("shows a spinner until the permission is answered", async () => {
      const permission = deferred<boolean>();
      LocationManager.requestPermissions.mockReturnValueOnce(
        permission.promise,
      );
      await renderWithProviders(<PlaceMap />, { gestureRoot: true });

      expect(screen.queryByTestId("map-view")).toBeNull();
      expect(
        screen.container.queryAll((node) => node.type === "ActivityIndicator"),
      ).toHaveLength(1);

      await act(async () => permission.resolve(true));
      await flush();
      expect(map()).toBeOnTheScreen();
    });

    it("follows the user once the permission is granted", async () => {
      await renderMap();

      expect(LocationManager.requestPermissions).toHaveBeenCalledTimes(1);
      expect(LocationManager.start).toHaveBeenCalledTimes(1);
      expect(map()).toHaveProp("compass", false);
      expect(map()).toHaveProp("attribution", false);
      expect(tracking()).toBe("default");
      expect(camera()).toHaveProp("initialViewState", { zoom: 15 });
      expect(screen.getByTestId("maplibre.UserLocation")).toBeOnTheScreen();
      expect(compass()).toBeOnTheScreen();
      expect(myLocation()).toBeEnabled();
    });

    it("shows a plain map with the built-in compass when the permission is denied", async () => {
      LocationManager.requestPermissions.mockResolvedValueOnce(false);
      await renderMap();

      expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
      expect(LocationManager.start).not.toHaveBeenCalled();
      expect(map()).toHaveProp("compass", true);
      expect(camera()).toBeNull();
      expect(screen.queryByTestId("maplibre.UserLocation")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Go to my location" }),
      ).toBeNull();
    });

    it("treats a failed permission request as denied", async () => {
      LocationManager.requestPermissions.mockRejectedValueOnce(
        new Error("no activity"),
      );
      await renderMap();

      expect(map()).toHaveProp("compass", true);
      expect(LocationManager.start).not.toHaveBeenCalled();
    });

    it("keeps the top control without location when the permission is denied", async () => {
      LocationManager.requestPermissions.mockResolvedValueOnce(false);
      await renderMap({ topControl: <Text>Layers</Text> });

      expect(screen.getByText("Layers")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Go to my location" }),
      ).toBeNull();
    });

    it.each([
      ["granted", (p: ReturnType<typeof deferred<boolean>>) => p.resolve(true)],
      [
        "fails",
        (p: ReturnType<typeof deferred<boolean>>) =>
          p.reject(new Error("gone")),
      ],
    ])(
      "ignores a permission answer that %s after unmount",
      async (_, answer) => {
        const error = jest.spyOn(console, "error");
        const permission = deferred<boolean>();
        LocationManager.requestPermissions.mockReturnValueOnce(
          permission.promise,
        );
        const view = await renderWithProviders(<PlaceMap />, {
          gestureRoot: true,
        });

        await view.unmount();
        await act(async () => answer(permission));
        await flush();

        expect(LocationManager.start).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
      },
    );
  });

  describe("initial place", () => {
    it("opens on the given place without looking it up", async () => {
      await renderMap({
        initialPlace: cafe,
        renderPrimaryAction: (place) => <Text>{`Send ${place.name}`}</Text>,
      });

      expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
      expect(screen.getByText("Send Cafe Nowy Swiat")).toBeOnTheScreen();
      expect(pin()).toHaveProp("lngLat", [21.02, 52.23]);
      expect(camera()).toHaveProp("initialViewState", {
        center: [21.02, 52.23],
        zoom: 15,
      });
      expect(tracking()).toBeUndefined();
      expect(reverseGeocode).not.toHaveBeenCalled();
    });

    it("still centers the camera on it without the location permission", async () => {
      LocationManager.requestPermissions.mockResolvedValueOnce(false);
      await renderMap({ initialPlace: cafe });

      expect(camera()).toHaveProp("initialViewState", {
        center: [21.02, 52.23],
        zoom: 15,
      });
      expect(screen.queryByTestId("maplibre.UserLocation")).toBeNull();
    });
  });

  describe("tapping the map", () => {
    it("drops a pin, looks up the address and opens the sheet", async () => {
      const onPlaceOpen = jest.fn();
      const dismiss = jest.spyOn(Keyboard, "dismiss");
      await renderMap({ onPlaceOpen });

      await pressMap(21.0123456, 52.2345678);

      expect(reverseGeocode).toHaveBeenCalledWith({
        lat: 52.23457,
        lon: 21.01235,
        lang: "en",
      });
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();
      expect(pin()).toHaveProp("lngLat", [21.0123456, 52.2345678]);
      expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
        center: [21.0123456, 52.2345678],
        duration: 400,
      });
      expect(tracking()).toBeUndefined();
      expect(onPlaceOpen).toHaveBeenCalledTimes(1);
      expect(dismiss).toHaveBeenCalled();
      expect(creditFrame()).toHaveProp("pointerEvents", "none");
    });

    it("shows a skeleton while the address loads", async () => {
      const lookup = deferred<PlaceDetails | null>();
      jest.mocked(reverseGeocode).mockReturnValueOnce(lookup.promise);
      await renderMap();

      await pressMap(21.01, 52.23);

      expect(pin()).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Dismiss place details" }),
      ).toBeNull();
      await act(async () => lookup.resolve(cafe));
      await flush();
      expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    });

    it("shows a dropped pin when nothing is found there", async () => {
      jest.mocked(reverseGeocode).mockResolvedValueOnce(null);
      await renderMap();

      await pressMap(21.01, 52.23);

      expect(await screen.findByText("Dropped Pin")).toBeOnTheScreen();
    });

    it("shows an error and retries the lookup", async () => {
      jest.mocked(reverseGeocode).mockRejectedValue(new Error("offline"));
      await renderMap();

      await pressMap(21.01, 52.23);
      // The lookup retries once after a second before failing.
      await flush(1100);
      await flush(100);

      expect(
        screen.getByText(/Could not load place details\./),
      ).toBeOnTheScreen();
      expect(reverseGeocode).toHaveBeenCalledTimes(2);

      jest.mocked(reverseGeocode).mockResolvedValue(cafe);
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
      await flush();

      expect(reverseGeocode).toHaveBeenCalledTimes(3);
      expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    });

    it("lets the screen take the tap first", async () => {
      const onMapPress = jest.fn(() => true);
      const onPlaceOpen = jest.fn();
      await renderMap({ onMapPress, onPlaceOpen });

      await pressMap(21.01, 52.23);

      expect(onMapPress).toHaveBeenCalledTimes(1);
      expect(reverseGeocode).not.toHaveBeenCalled();
      expect(pin()).toBeNull();
      expect(onPlaceOpen).not.toHaveBeenCalled();
      expect(tracking()).toBe("default");
      // The credit chip goes away on any tap.
      expect(creditFrame()).toHaveProp("pointerEvents", "none");
    });

    it("opens the place when the screen does not take the tap", async () => {
      const onMapPress = jest.fn(() => false);
      await renderMap({ onMapPress });

      await pressMap(21.01, 52.23);

      expect(onMapPress).toHaveBeenCalledTimes(1);
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    });

    it("does not move the camera when there is no camera", async () => {
      LocationManager.requestPermissions.mockResolvedValueOnce(false);
      await renderMap();

      await pressMap(21.01, 52.23);

      expect(cameraRefMethods.easeTo).not.toHaveBeenCalled();
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    });
  });

  describe("closing the place", () => {
    it("closes the sheet, removes the pin and clears the search", async () => {
      await renderMap();
      await fireEvent.changeText(searchInput(), "cafe");
      await pressMap(21.01, 52.23);
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();

      await fireEvent.press(closeSheet());

      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
      expect(pin()).toBeNull();
      expect(searchInput()).toHaveDisplayValue("");
    });

    it("closes the error, removes the pin and lets the next tap look up again", async () => {
      jest.mocked(reverseGeocode).mockRejectedValue(new Error("offline"));
      await renderMap();
      await pressMap(21.01, 52.23);
      await flush(1100);
      await flush(100);
      expect(
        screen.getByText(/Could not load place details\./),
      ).toBeOnTheScreen();
      expect(pin()).toBeOnTheScreen();

      await fireEvent.press(closeSheet());

      expect(screen.queryByText(/Could not load place details\./)).toBeNull();
      expect(pin()).toBeNull();

      jest.mocked(reverseGeocode).mockResolvedValue(cafe);
      await pressMap(21.02, 52.24);
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    });

    it("closes the place from the clear button of the search bar", async () => {
      await renderMap();
      await fireEvent.changeText(searchInput(), "cafe");
      await pressMap(21.01, 52.23);

      await fireEvent.press(
        screen.getByRole("button", { name: "Clear search" }),
      );

      expect(pin()).toBeNull();
      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
    });

    it("lets the parent screen close the place through its ref", async () => {
      const ref = createRef<PlaceMapHandle>();
      await renderMap({ ref, initialPlace: cafe });
      expect(pin()).toBeOnTheScreen();

      await act(async () => ref.current!.closePlace());

      expect(pin()).toBeNull();
      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
    });
  });

  describe("search", () => {
    it("flies to a search result near the current map center and shows its details", async () => {
      const onPlaceOpen = jest.fn();
      jest
        .mocked(searchPlaces)
        .mockResolvedValue([feature("National Museum", [21.025, 52.2316])]);
      await renderMap({ onPlaceOpen });

      await act(async () => {
        map().props.onRegionDidChange({
          nativeEvent: { bearing: 0, center: [21.1, 52.3] },
        });
      });
      await fireEvent(searchInput(), "focus");
      await fireEvent.changeText(searchInput(), "museum");
      await flush(400);
      await flush();
      await fireEvent.press(screen.getByText("National Museum"));
      await flush();

      expect(searchPlaces).toHaveBeenCalledWith({
        query: "museum",
        lat: 52.3,
        lon: 21.1,
      });
      expect(cameraRefMethods.flyTo).toHaveBeenCalledWith({
        center: [21.025, 52.2316],
        zoom: 15,
        duration: 1200,
      });
      expect(pin()).toHaveProp("lngLat", [21.025, 52.2316]);
      expect(screen.getByText("Museum")).toBeOnTheScreen();
      expect(reverseGeocode).not.toHaveBeenCalled();
      expect(onPlaceOpen).toHaveBeenCalledTimes(1);
      expect(tracking()).toBeUndefined();
    });

    it("keeps a closer zoom when flying to a result", async () => {
      mapRefMethods.getZoom.mockResolvedValue(17);
      jest
        .mocked(searchPlaces)
        .mockResolvedValue([feature("National Museum", [21.025, 52.2316])]);
      await renderMap();

      await fireEvent(searchInput(), "focus");
      await fireEvent.changeText(searchInput(), "museum");
      await fireEvent(searchInput(), "submitEditing");
      await flush();

      expect(cameraRefMethods.flyTo).toHaveBeenCalledWith(
        expect.objectContaining({ zoom: 17 }),
      );
    });

    it("opens a recent place saved without details as a generic place", async () => {
      await AsyncStorage.setItem(
        "@search-history/places",
        JSON.stringify([
          {
            id: "N9",
            name: "Old Town",
            displayName: "Warszawa",
            latitude: 52.25,
            longitude: 21.01,
          },
        ]),
      );
      await renderMap();

      await fireEvent(searchInput(), "focus");
      await flush();
      await fireEvent.press(screen.getByText("Old Town"));
      await flush();

      expect(screen.getByText("Place")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Dismiss place details" }),
      ).toBeOnTheScreen();
      expect(pin()).toHaveProp("lngLat", [21.01, 52.25]);
    });

    it("does not move the camera to a result when there is no camera", async () => {
      LocationManager.requestPermissions.mockResolvedValueOnce(false);
      jest
        .mocked(searchPlaces)
        .mockResolvedValue([feature("National Museum", [21.025, 52.2316])]);
      await renderMap();

      await fireEvent(searchInput(), "focus");
      await fireEvent.changeText(searchInput(), "museum");
      await fireEvent(searchInput(), "submitEditing");
      await flush();

      expect(mapRefMethods.getZoom).not.toHaveBeenCalled();
      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
      expect(pin()).toHaveProp("lngLat", [21.025, 52.2316]);
    });

    it("shows a back button when asked", async () => {
      await renderMap({ leading: "back" });

      expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
    });
  });

  describe("my location", () => {
    it("closes the place, flies to the user and follows them after the flight", async () => {
      await renderMap({ initialPlace: cafe });
      expect(tracking()).toBeUndefined();

      await tapMyLocation();
      await flush();

      expect(pin()).toBeNull();
      expect(cameraRefMethods.flyTo).toHaveBeenCalledWith({
        center: DEFAULT_CENTER,
        zoom: 15,
        duration: 800,
      });
      expect(tracking()).toBeUndefined();

      // 800 ms flight + 150 ms before following.
      await flush(940);
      expect(tracking()).toBe("default");
    });

    it("just follows the user when no position is known yet", async () => {
      await renderMap({ initialPlace: cafe });
      LocationManager.getCurrentPosition.mockResolvedValue(null);

      await tapMyLocation();
      await flush();

      expect(mapRefMethods.getViewState).not.toHaveBeenCalled();
      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
      expect(tracking()).toBe("default");
    });

    it("stops when the user taps the map while the position is coming", async () => {
      await renderMap({ initialPlace: cafe });
      const position = deferred<ReturnType<typeof mockPosition>>();
      LocationManager.getCurrentPosition.mockReturnValueOnce(position.promise);

      await tapMyLocation();
      await pressMap(21.01, 52.23);
      await act(async () => position.resolve(mockPosition()));
      await flush(2000);

      expect(mapRefMethods.getViewState).not.toHaveBeenCalled();
      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
      expect(tracking()).toBeUndefined();
    });

    it("stops when the map is gone by the time the position comes", async () => {
      const view = await renderMap();
      const position = deferred<ReturnType<typeof mockPosition>>();
      LocationManager.getCurrentPosition.mockReturnValueOnce(position.promise);

      await tapMyLocation();
      await view.unmount();
      await act(async () => position.resolve(mockPosition()));

      expect(mapRefMethods.getViewState).not.toHaveBeenCalled();
    });

    it("stops when the user pans the map while the view is being read", async () => {
      await renderMap({ initialPlace: cafe });
      const viewState = deferred<unknown>();
      mapRefMethods.getViewState.mockReturnValueOnce(viewState.promise);

      await tapMyLocation();
      await flush();
      await regionWillChange(true);
      await act(async () =>
        viewState.resolve({
          center: DEFAULT_CENTER,
          zoom: 14,
          bearing: 0,
          pitch: 0,
          bounds: [21.0, 52.2, 21.03, 52.25],
        }),
      );
      await flush(2000);

      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
      expect(tracking()).toBeUndefined();
      expect(creditFrame()).toHaveProp("pointerEvents", "none");
    });

    it("stops when the camera is gone by the time the view is read", async () => {
      const view = await renderMap();
      const viewState = deferred<unknown>();
      mapRefMethods.getViewState.mockReturnValueOnce(viewState.promise);

      await tapMyLocation();
      await flush();
      await view.unmount();
      await act(async () =>
        viewState.resolve({
          center: DEFAULT_CENTER,
          zoom: 14,
          bearing: 0,
          pitch: 0,
          bounds: [21.0, 52.2, 21.03, 52.25],
        }),
      );

      expect(cameraRefMethods.flyTo).not.toHaveBeenCalled();
    });

    it("does not follow the user after a flight the user interrupted", async () => {
      await renderMap({ initialPlace: cafe });

      await tapMyLocation();
      await flush();
      expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(1);
      await regionWillChange(true);
      await flush(2000);

      expect(tracking()).toBeUndefined();
    });

    it("keeps going when the camera moves by itself", async () => {
      await renderMap({ initialPlace: cafe });

      await tapMyLocation();
      await flush();
      await regionWillChange(false);
      await flush(1000);

      expect(tracking()).toBe("default");
      expect(creditFrame()).toHaveProp("pointerEvents", "box-none");
    });

    it("does not follow the user after the compass was used", async () => {
      await renderMap({ initialPlace: cafe });

      await tapMyLocation();
      await flush();
      await fireEvent.press(compass());
      await flush(2000);

      expect(tracking()).toBeUndefined();
    });

    it("uses the compass without a move in progress", async () => {
      await renderMap();

      await fireEvent.press(compass());
      await flush();

      expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
        center: DEFAULT_CENTER,
        bearing: 0,
        duration: 400,
      });
    });

    it("can fly to the user again after a finished move", async () => {
      await renderMap({ initialPlace: cafe });
      await tapMyLocation();
      await flush();
      await flush(1000);
      expect(tracking()).toBe("default");

      await tapMyLocation();
      await flush();

      expect(cameraRefMethods.flyTo).toHaveBeenCalledTimes(2);
      expect(tracking()).toBeUndefined();
      await flush(1000);
      expect(tracking()).toBe("default");
    });
  });

  describe("camera and map events", () => {
    it("tracks the camera's follow mode as the map reports it", async () => {
      await renderMap();

      await act(async () => {
        camera()!.props.onTrackUserLocationChange({
          nativeEvent: { trackUserLocation: "heading" },
        });
      });
      expect(tracking()).toBe("heading");

      await act(async () => {
        camera()!.props.onTrackUserLocationChange({
          nativeEvent: { trackUserLocation: null },
        });
      });
      expect(tracking()).toBeUndefined();
    });

    it("turns the compass icon with the map", async () => {
      await renderMap();
      const icon = () => compass().children[0] as TestInstance;

      await act(async () => {
        map().props.onRegionIsChanging({
          nativeEvent: { bearing: 90, center: DEFAULT_CENTER },
        });
      });
      expect(icon()).toHaveStyle({ transform: [{ rotate: "-135deg" }] });

      await act(async () => {
        map().props.onRegionDidChange({
          nativeEvent: { bearing: 180, center: DEFAULT_CENTER },
        });
      });
      expect(icon()).toHaveStyle({ transform: [{ rotate: "-225deg" }] });
    });

    it("hides the credit chip five seconds after the map loads", async () => {
      await renderMap();
      expect(creditFrame()).toHaveProp("pointerEvents", "box-none");

      await act(async () => {
        map().props.onDidFinishLoadingMap();
      });
      await flush(5000);

      expect(creditFrame()).toHaveProp("pointerEvents", "none");
    });

    it("draws the screen's layers inside the map", async () => {
      await renderMap({ children: <Text>Friends routes</Text> });

      expect(map()).toContainElement(screen.getByText("Friends routes"));
    });

    it("lifts the map controls above an overlay of the screen", async () => {
      const view = await renderMap();
      const controls = () => compass().parent!;
      expect(getAnimatedStyle(controls())).toMatchObject({
        transform: [{ translateY: -0 }],
      });

      await view.rerender(<PlaceMap overlayHeight={120} />);
      await flush(300);

      expect(getAnimatedStyle(controls())).toMatchObject({
        transform: [{ translateY: -120 }],
      });
    });
  });

  it.each([
    [false, "light"],
    [true, "dark"],
  ] as const)(
    "picks the map style from the theme (dark: %s)",
    async (isDark, scheme) => {
      await renderWithProviders(<PlaceMap />, { isDark, gestureRoot: true });
      await flush();

      expect(map()).toHaveProp("mapStyle", MAP_STYLE_JSON[scheme]);
    },
  );
});
