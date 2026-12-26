import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import {
  axiosResponse,
  makeFeedRoute,
  makeProfile,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import MapScreen from "@/app/(tabs)/map";
import type { PlaceMapProps } from "@/components/place-map";
import { getFeedMap } from "@/lib/api/feed";
import { reverseGeocode } from "@/lib/api/geocoding";
import { getMe } from "@/lib/api/users";
import type { FeedMapResponse } from "@/lib/types/api";

import { deferred } from "../screen.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/feed");
jest.mock("@/lib/api/users");
jest.mock("@/lib/api/geocoding", () => ({
  ...jest.requireActual("@/lib/api/geocoding"),
  reverseGeocode: jest.fn(),
}));

// The real PlaceMap renders; the wrapper only records its latest props, so the tests can
// read overlayHeight (it only drives an animated offset of the map controls).
const mockPlaceMapProps: { current?: PlaceMapProps } = {};
jest.mock("@/components/place-map", () => {
  const actual = jest.requireActual("@/components/place-map");
  return {
    ...actual,
    PlaceMap: (props: PlaceMapProps) => {
      mockPlaceMapProps.current = props;
      return <actual.PlaceMap {...props} />;
    },
  };
});

const OLD_TOWN = makeFeedRoute({
  id: 300,
  name: "Old Town walk",
  participants: [
    makeUser({ id: 2, username: "anna", firstName: "Anna", lastName: "Nowak" }),
  ],
});
const RIVER = makeFeedRoute({ id: 301, name: "River loop" });

const layersSwitch = () =>
  screen.getByRole("switch", { name: "Friends' routes" });
const routesSource = () =>
  screen.getByTestId("maplibre.GeoJSONSource.friends-routes");
const selectedPin = () =>
  screen.queryByTestId("maplibre.ViewAnnotation.selected-place");
const openRouteButton = (name: string) =>
  screen.queryByRole("button", { name: `Open route ${name}` });

async function pressRoute(id: number) {
  await act(async () =>
    routesSource().props.onPress({
      stopPropagation: jest.fn(),
      nativeEvent: { features: [{ properties: { id } }] },
    }),
  );
}

async function pressMap(lon = 21.01, lat = 52.23) {
  await act(async () =>
    screen
      .getByTestId("map-view")
      .props.onPress({ nativeEvent: { lngLat: [lon, lat] } }),
  );
}

/** Renders the map tab and turns the friends' routes layer on. */
async function renderWithRoutes(routes = [OLD_TOWN, RIVER]) {
  jest
    .mocked(getFeedMap)
    .mockResolvedValue(axiosResponse<FeedMapResponse>({ routes }));
  const view = await renderWithProviders(<MapScreen />, {
    queryClient,
    gestureRoot: true,
  });
  await fireEvent.press(
    await screen.findByRole("switch", { name: "Friends' routes" }),
  );
  await screen.findByTestId("maplibre.GeoJSONSource.friends-routes");
  return view;
}

/** The view around the route card that reports the card's height. */
function cardWrapper() {
  let node = openRouteButton("Old Town walk")!.parent;
  while (node && typeof node.props.onLayout !== "function") node = node.parent;
  return node!;
}

let queryClient = createTestQueryClient();

beforeEach(async () => {
  queryClient = createTestQueryClient();
  // The layer choice is saved in AsyncStorage, whose in-memory mock outlives a test.
  await AsyncStorage.clear();
  mockPlaceMapProps.current = undefined;
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest.mocked(reverseGeocode).mockResolvedValue(null);
});

// Reverse geocoding keeps unused results for 5 minutes. Clearing the cache stops those
// timers, which would otherwise keep Jest running after the tests finish.
afterEach(() => queryClient.clear());

describe("MapScreen friends' routes layer", () => {
  it("starts with the friends' routes layer off", async () => {
    await renderWithProviders(<MapScreen />, {
      queryClient,
      gestureRoot: true,
    });

    expect(await screen.findByTestId("map-view")).toBeOnTheScreen();
    expect(layersSwitch()).not.toBeChecked();
    expect(
      screen.queryByTestId("maplibre.GeoJSONSource.friends-routes"),
    ).not.toBeOnTheScreen();
    expect(getFeedMap).not.toHaveBeenCalled();
  });

  it("shows the layer button busy while the routes load, then draws them", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<FeedMapResponse>>>();
    jest.mocked(getFeedMap).mockReturnValue(request.promise);
    await renderWithProviders(<MapScreen />, {
      queryClient,
      gestureRoot: true,
    });

    await fireEvent.press(
      await screen.findByRole("switch", { name: "Friends' routes" }),
    );

    expect(layersSwitch().props.accessibilityState).toMatchObject({
      checked: true,
      busy: true,
    });
    expect(
      screen.queryByTestId("maplibre.GeoJSONSource.friends-routes"),
    ).not.toBeOnTheScreen();

    await act(async () =>
      request.resolve(axiosResponse({ routes: [OLD_TOWN, RIVER] })),
    );

    expect(
      await screen.findByTestId("maplibre.GeoJSONSource.friends-routes"),
    ).toBeOnTheScreen();
    expect(routesSource().props.data.features).toHaveLength(2);
    expect(layersSwitch().props.accessibilityState).toMatchObject({
      checked: true,
      busy: false,
    });
    expect(
      screen.getByTestId("maplibre.Layer.friends-routes-selected"),
    ).toHaveProp("filter", ["==", ["get", "id"], -1]);
  });

  it("hides the routes and the card when the layer is turned off", async () => {
    await renderWithRoutes();
    await pressRoute(300);
    expect(openRouteButton("Old Town walk")).toBeOnTheScreen();

    await fireEvent.press(layersSwitch());

    expect(layersSwitch()).not.toBeChecked();
    expect(openRouteButton("Old Town walk")).not.toBeOnTheScreen();
    expect(
      screen.queryByTestId("maplibre.GeoJSONSource.friends-routes"),
    ).not.toBeOnTheScreen();
  });
});

describe("MapScreen route card", () => {
  it("shows the tapped route in a card and highlights it", async () => {
    await renderWithRoutes();

    await pressRoute(300);

    expect(openRouteButton("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(
      screen.getByTestId("maplibre.Layer.friends-routes-selected"),
    ).toHaveProp("filter", ["==", ["get", "id"], 300]);
  });

  it("opens the route from the card", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await fireEvent.press(openRouteButton("Old Town walk")!);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/route/[routeId]",
      params: { routeId: "300" },
    });
  });

  it("opens the author's profile from the card", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await fireEvent.press(
      screen.getByRole("button", { name: "Open Anna Nowak's profile" }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/user/[username]",
      params: { username: "anna" },
    });
  });

  it("closes the card when the same route is tapped again", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await pressRoute(300);

    expect(openRouteButton("Old Town walk")).not.toBeOnTheScreen();
  });

  it("switches the card to another tapped route", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await pressRoute(301);

    expect(openRouteButton("Old Town walk")).not.toBeOnTheScreen();
    expect(openRouteButton("River loop")).toBeOnTheScreen();
  });

  it("closes the card instead of dropping a pin when the map is tapped", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await pressMap();

    expect(openRouteButton("Old Town walk")).not.toBeOnTheScreen();
    expect(selectedPin()).not.toBeOnTheScreen();
    expect(reverseGeocode).not.toHaveBeenCalled();
  });

  it("closes an open place when a route is tapped", async () => {
    await renderWithRoutes();
    await pressMap();
    expect(selectedPin()).toBeOnTheScreen();

    await pressRoute(300);

    expect(selectedPin()).not.toBeOnTheScreen();
    expect(openRouteButton("Old Town walk")).toBeOnTheScreen();
  });

  it("drops the card when the selected route is no longer among the friends' routes", async () => {
    await renderWithRoutes();
    await pressRoute(300);

    await act(async () =>
      queryClient.setQueryData<FeedMapResponse>(["feed", "map"], {
        routes: [RIVER],
      }),
    );

    await waitFor(() =>
      expect(openRouteButton("Old Town walk")).not.toBeOnTheScreen(),
    );
    expect(mockPlaceMapProps.current?.overlayHeight).toBe(0);
  });

  it("lifts the map controls above the card", async () => {
    await renderWithRoutes();
    expect(mockPlaceMapProps.current?.overlayHeight).toBe(0);

    await pressRoute(300);
    // Before the card is measured only the 8 px margin is reserved.
    expect(mockPlaceMapProps.current?.overlayHeight).toBe(8);

    await fireEvent(cardWrapper(), "layout", {
      nativeEvent: { layout: { x: 8, y: 600, width: 344, height: 132 } },
    });
    expect(mockPlaceMapProps.current?.overlayHeight).toBe(140);

    await pressRoute(300);
    expect(mockPlaceMapProps.current?.overlayHeight).toBe(0);
  });
});

describe("MapScreen places", () => {
  it("drops a pin with Send, Copy and Share actions when no route is selected", async () => {
    await renderWithProviders(<MapScreen />, {
      queryClient,
      gestureRoot: true,
    });
    await screen.findByTestId("map-view");

    await pressMap(21.01, 52.23);

    expect(selectedPin()).toBeOnTheScreen();
    expect(await screen.findByText("Dropped Pin")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Copy place info" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Share place" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Send" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/send-place",
      params: { place: expect.any(String) },
    });
    const { params } = jest.mocked(router.push).mock.calls[0][0] as unknown as {
      params: { place: string };
    };
    expect(JSON.parse(params.place)).toMatchObject({
      name: "Dropped Pin",
      latitude: 52.23,
      longitude: 21.01,
    });
  });

  it("shows the route card before the profile has loaded", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    await renderWithRoutes();

    await pressRoute(300);

    expect(openRouteButton("Old Town walk")).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByText("Anna Nowak")).toBeOnTheScreen(),
    );
  });
});
