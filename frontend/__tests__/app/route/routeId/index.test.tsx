import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import {
  AppState,
  PermissionsAndroid,
  Platform,
  type AppStateStatus,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { GeolocationPosition } from "@maplibre/maplibre-react-native";
import { focusManager } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import type { BottomSheetProps } from "@gorhom/bottom-sheet";
import type { SortableGridProps } from "react-native-sortables";

import RouteScreen from "@/app/route/[routeId]/index";
import { getChat } from "@/lib/api/chats";
import { getPublicProfile } from "@/lib/api/profiles";
import {
  deleteRoute,
  getRoute,
  getRouteSuggestions,
  removeRouteStop,
  reorderRouteStops,
  retryRoutePath,
  suggestRoutePlaces,
  updateRoute,
} from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import {
  getMapSupport,
  openRouteInMaps,
  openStopInMaps,
  type MapApp,
} from "@/lib/map-apps";
import { saveGpx } from "@/lib/save-gpx";
import {
  clearRouteProgress,
  getRouteProgress,
  saveRouteProgress,
} from "@/lib/storage/route-progress";
import type {
  ChatResponse,
  RouteResponse,
  RouteStopResponse,
  RouteSuggestionsResponse,
} from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeEmptyPath,
  makeFeedRoute,
  makePlace,
  makeProfile,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";
import {
  cameraRefMethods,
  LocationManager,
  mockPosition,
} from "@/test/mocks/maplibre";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { hostsOfType } from "../../../components/chats/chats.helpers";
import { refocus } from "../../../hooks/focus.helpers";
import {
  makeCompletion,
  makeSuggestion,
  makeSuggestions,
} from "../../../components/routes/routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/users");
jest.mock("@/lib/api/profiles");
jest.mock("@/lib/save-gpx");
jest.mock("@/lib/map-apps", () => ({
  ...jest.requireActual("@/lib/map-apps"),
  getMapSupport: jest.fn(),
  openRouteInMaps: jest.fn(),
  openStopInMaps: jest.fn(),
}));
jest.mock(
  "expo-router",
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("../../../hooks/focus.helpers").expoRouterWithRefocus,
);

// The shared mock has no __esModule flag, so RouteSheet's default import would get the
// whole module object. This one also renders the sheet's custom handle and background.
jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual("@gorhom/bottom-sheet/mock");
  function BottomSheet(props: BottomSheetProps) {
    const Handle = props.handleComponent as React.ComponentType<object>;
    const Background = props.backgroundComponent as React.ComponentType<{
      style: object;
    }>;
    return React.createElement(
      React.Fragment,
      null,
      React.createElement(Background, { style: { opacity: 1 } }),
      React.createElement(Handle),
      props.children,
    );
  }
  return { ...actual, __esModule: true, default: BottomSheet };
});

// Drag gestures cannot be driven in Jest: the real Sortable.Grid is wrapped to record its
// props, so a test can report a drop the way the library does.
const mockGridProps: { current: SortableGridProps<RouteStopResponse> | null } =
  {
    current: null,
  };
jest.mock("react-native-sortables", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual<typeof import("react-native-sortables")>(
    "react-native-sortables",
  );
  const Grid = actual.default.Grid as React.ComponentType<
    SortableGridProps<RouteStopResponse>
  >;
  function RecordingGrid(props: SortableGridProps<RouteStopResponse>) {
    mockGridProps.current = props;
    return React.createElement(Grid, props);
  }
  return {
    ...actual,
    __esModule: true,
    default: { ...actual.default, Grid: RecordingGrid },
  };
});

const me = makeProfile({ id: 1 });
const anna = makeUser({
  id: 2,
  firstName: "Anna",
  lastName: "Nowak",
  username: "anna",
});
const chat = makeChat({ id: 50, type: "DIRECT", name: null, members: [anna] });
const stops = [
  makeRouteStop({
    id: 401,
    place: makePlace({
      name: "Palace of Culture",
      latitude: 52.2,
      longitude: 21.0,
    }),
  }),
  makeRouteStop({
    id: 402,
    place: makePlace({ name: "Old Town", latitude: 52.3, longitude: 21.1 }),
  }),
];
const route = makeRoute({
  id: 300,
  chatId: 50,
  name: "Old Town walk",
  member: true,
  canEdit: true,
  stops,
  interests: [{ user: anna, categories: ["MUSEUMS"] }],
});
const suggestionSet = makeSuggestions({
  suggestions: [
    makeSuggestion({
      id: 701,
      place: makePlace({
        name: "National Museum",
        latitude: 52.25,
        longitude: 20.9,
      }),
    }),
  ],
});

interface Seed {
  route?: RouteResponse;
  chat?: ChatResponse;
  suggestions?: RouteSuggestionsResponse | null;
  routeApps?: MapApp[];
  canOpenStop?: boolean;
}

function renderScreen({
  route: seededRoute = route,
  chat: seededChat = chat,
  suggestions = suggestionSet,
  routeApps = ["google"],
  canOpenStop = true,
}: Seed = {}) {
  const queryClient = createTestQueryClient();
  const mapSupport = { routeApps, canOpenStop };
  queryClient.setQueryData(["map-support"], mapSupport);
  jest.mocked(getMapSupport).mockResolvedValue(mapSupport);
  queryClient.setQueryDefaults(["routes"], { retryDelay: 0 });
  queryClient.setQueryData(["routes", 300], seededRoute);
  jest.mocked(getRoute).mockResolvedValue(axiosResponse(seededRoute));
  queryClient.setQueryData(["chats", 50], seededChat);
  jest.mocked(getChat).mockResolvedValue(axiosResponse(seededChat));
  queryClient.setQueryData(["users", "me"], me);
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  queryClient.setQueryData(["routes", 300, "suggestions"], suggestions);
  jest
    .mocked(getRouteSuggestions)
    .mockResolvedValue(axiosResponse(suggestions!));
  return renderWithProviders(<RouteScreen />, {
    queryClient,
    gestureRoot: true,
  });
}

function renderUncached() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(["routes"], { retryDelay: 0 });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  return renderWithProviders(<RouteScreen />, {
    queryClient,
    gestureRoot: true,
  });
}

function modalHost() {
  return hostsOfType("Modal")[0];
}

async function returnToApp() {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

describe("RouteScreen", () => {
  afterEach(async () => {
    focusManager.setFocused(undefined);
    await clearRouteProgress();
  });

  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ routeId: "300" });
    jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
    jest.mocked(openStopInMaps).mockResolvedValue(true);
    jest.mocked(getMapSupport).mockResolvedValue({
      routeApps: ["google"],
      canOpenStop: true,
    });
    jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false);
    mockGridProps.current = null;
  });

  describe("your location", () => {
    const dot = () => screen.queryByTestId("maplibre.UserLocation");

    it("is on the map when it's allowed, without asking", async () => {
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(true);
      await renderScreen();

      await waitFor(() => expect(dot()).toBeOnTheScreen());
      expect(PermissionsAndroid.check).toHaveBeenCalledWith(
        "android.permission.ACCESS_FINE_LOCATION",
      );
      expect(LocationManager.requestPermissions).not.toHaveBeenCalled();
    });

    it("waits for the last known position, so the dot is there at once", async () => {
      let load!: (position: GeolocationPosition) => void;
      LocationManager.getCurrentPosition.mockReturnValue(
        new Promise<GeolocationPosition>((resolve) => {
          load = resolve;
        }),
      );
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(true);
      await renderScreen();
      await waitFor(() =>
        expect(LocationManager.getCurrentPosition).toHaveBeenCalled(),
      );
      expect(dot()).not.toBeOnTheScreen();

      await act(async () => load(mockPosition()));

      await waitFor(() => expect(dot()).toBeOnTheScreen());
    });

    it("appears once it's allowed in the phone's settings, and is never asked for", async () => {
      await renderScreen();
      await waitFor(() => expect(PermissionsAndroid.check).toHaveBeenCalled());
      expect(dot()).not.toBeOnTheScreen();

      jest.mocked(PermissionsAndroid.check).mockResolvedValue(true);
      await returnToApp();

      await waitFor(() => expect(dot()).toBeOnTheScreen());
      expect(LocationManager.requestPermissions).not.toHaveBeenCalled();
    });

    it.each([true, false])(
      "follows the library's answer on iPhone (%s), without waiting for a position",
      async (isAllowed) => {
        jest.replaceProperty(Platform, "OS", "ios");
        LocationManager.getCurrentPosition.mockReturnValue(
          new Promise(() => {}),
        );
        LocationManager.requestPermissions.mockResolvedValue(isAllowed);
        await renderScreen();

        await waitFor(() =>
          expect(LocationManager.requestPermissions).toHaveBeenCalled(),
        );
        await act(async () => {});
        await waitFor(() => expect(dot() !== null).toBe(isAllowed));
        expect(PermissionsAndroid.check).not.toHaveBeenCalled();
      },
    );
  });

  describe("loading", () => {
    it("shows a spinner while the route loads", async () => {
      jest.mocked(getRoute).mockReturnValue(new Promise(() => {}));
      await renderUncached();

      expect(screen.getByRole("heading", { name: "Route" })).toBeOnTheScreen();
      expect(
        screen.container.queryAll((node) => node.type === "ActivityIndicator"),
      ).toHaveLength(1);
    });

    it("shows a load error with a retry", async () => {
      jest
        .mocked(getRoute)
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockResolvedValue(
          axiosResponse({ ...route, chatId: null, member: false }),
        );
      await renderUncached();

      expect(await screen.findByText("Server error")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(
        await screen.findByRole("heading", { name: "Old Town walk" }),
      ).toBeOnTheScreen();
    });

    it("falls back to a generic load error", async () => {
      jest.mocked(getRoute).mockRejectedValue(new Error(""));
      await renderUncached();

      expect(
        await screen.findByText("Couldn't load this route"),
      ).toBeOnTheScreen();
    });

    it("drops a route deleted meanwhile from the feed and its progress", async () => {
      const queryClient = createTestQueryClient();
      queryClient.setQueryData(["routes", 300], route);
      queryClient.setQueryData(["feed"], {
        pages: [
          {
            routes: [makeFeedRoute({ id: 300 }), makeFeedRoute({ id: 301 })],
            nextCursor: null,
          },
        ],
        pageParams: [null],
      });
      jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
      jest.mocked(getChat).mockResolvedValue(axiosResponse(chat));
      jest
        .mocked(getRouteSuggestions)
        .mockResolvedValue(axiosResponse(suggestionSet));
      jest
        .mocked(getRoute)
        .mockRejectedValue(
          axiosError(404, { code: "ROUTE_NOT_FOUND", message: "Gone" }),
        );
      await saveRouteProgress(300, [401]);
      await renderWithProviders(<RouteScreen />, {
        queryClient,
        gestureRoot: true,
      });

      expect(
        await screen.findByText("This route isn't available"),
      ).toBeOnTheScreen();
      await waitFor(() => expect(getRouteProgress(300)).resolves.toBeNull());
      await waitFor(() =>
        expect(
          queryClient
            .getQueryData<{ pages: { routes: { id: number }[] }[] }>(["feed"])
            ?.pages[0].routes.map(({ id }) => id),
        ).toEqual([301]),
      );
    });
  });

  describe("planning a route", () => {
    it("shows the route on the map with its chat in the header", async () => {
      await renderScreen();

      expect(
        screen.getByRole("heading", { name: "Old Town walk" }),
      ).toBeOnTheScreen();
      expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
      expect(
        screen.getByTestId("maplibre.ViewAnnotation.stop-401"),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Stop 2: Old Town" }),
      ).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: /^Map data/ })).toBeOnTheScreen();
    });

    it("opens the add-stop screen", async () => {
      await renderScreen();

      await fireEvent.press(screen.getByRole("button", { name: /Add place/ }));

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]/add-stop",
        params: { routeId: "300" },
      });
    });

    it("changes the travel mode", async () => {
      jest.mocked(updateRoute).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));

      await waitFor(() =>
        expect(updateRoute).toHaveBeenCalledWith(300, {
          travelMode: "DRIVING",
        }),
      );
    });

    it("opens the route in the chosen map app and closes the popup", async () => {
      await renderScreen({ routeApps: ["google", "apple"] });

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      expect(openRouteInMaps).not.toHaveBeenCalled();
      expect(
        screen.getByRole("button", {
          name: "Apple Maps, Unavailable in walking mode",
        }),
      ).toBeDisabled();
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Google Maps, Whole route · 2 stops",
        }),
      );

      expect(openRouteInMaps).toHaveBeenCalledWith(
        route,
        "google",
        expect.any(AbortSignal),
      );
      expect(screen.queryByTestId("open-in-maps-popup")).not.toBeOnTheScreen();
    });

    it("opens a driving route in Apple Maps", async () => {
      const drivingRoute = { ...route, travelMode: "DRIVING" as const };
      await renderScreen({
        route: drivingRoute,
        routeApps: ["google", "apple"],
      });

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Apple Maps, Whole route · 2 stops",
        }),
      );

      expect(openRouteInMaps).toHaveBeenCalledWith(
        drivingRoute,
        "apple",
        expect.any(AbortSignal),
      );
    });

    it("opens a route too long for Google Maps in Mapy", async () => {
      const longRoute = {
        ...route,
        stops: Array.from({ length: 12 }, (_, index) =>
          makeRouteStop({ id: 500 + index }),
        ),
      };
      await renderScreen({ route: longRoute, routeApps: ["google", "mapy"] });

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      expect(
        screen.getByRole("button", { name: "Google Maps, Up to 10 stops" }),
      ).toBeDisabled();
      await fireEvent.press(
        screen.getByRole("button", { name: "Mapy, Whole route · 12 stops" }),
      );

      expect(openRouteInMaps).toHaveBeenCalledWith(
        longRoute,
        "mapy",
        expect.any(AbortSignal),
      );
      expect(screen.queryByTestId("open-in-maps-popup")).not.toBeOnTheScreen();
    });

    describe("while Mapy waits for the location", () => {
      const pressButton = (name: string | RegExp) =>
        fireEvent.press(screen.getByRole("button", { name }));

      async function waitInMapy() {
        let finish = () => {};
        jest.mocked(openRouteInMaps).mockReturnValueOnce(
          new Promise((resolve) => {
            finish = resolve;
          }),
        );
        const view = await renderScreen({ routeApps: ["google", "mapy"] });
        await pressButton(/Open in maps/);
        await pressButton("Mapy, Whole route · 2 stops");
        const [, , signal] = jest.mocked(openRouteInMaps).mock.calls[0];
        return { ...view, signal, finish: () => act(async () => finish()) };
      }

      it("says so in the row and closes the popup when Mapy opens", async () => {
        const { signal, finish } = await waitInMapy();

        const row = screen.getByRole("button", {
          name: "Mapy, Finding your location…",
        });
        expect(row).toBeDisabled();
        expect(row).toBeBusy();
        await fireEvent.press(row);
        expect(openRouteInMaps).toHaveBeenCalledTimes(1);
        expect(signal.aborted).toBe(false);

        await finish();
        expect(
          screen.queryByTestId("open-in-maps-popup"),
        ).not.toBeOnTheScreen();
      });

      it.each<
        [string, (view: Awaited<ReturnType<typeof waitInMapy>>) => unknown]
      >([
        ["Close", () => pressButton("Close")],
        ["the back button", () => fireEvent(modalHost(), "requestClose")],
        [
          "a tap outside",
          () =>
            fireEvent.press(screen.getByTestId("open-in-maps-popup-backdrop")),
        ],
        ["Google Maps", () => pressButton(/^Google Maps/)],
        ["Stop by stop", () => pressButton(/^Stop by stop/)],
        ["Export GPX", () => pressButton(/^Export GPX/)],
        ["another screen on top", refocus],
        ["leaving the route", ({ unmount }) => unmount()],
        [
          "a deleted route",
          async ({ queryClient }) => {
            jest
              .mocked(getRoute)
              .mockRejectedValue(
                axiosError(404, { code: "ROUTE_NOT_FOUND", message: "Gone" }),
              );
            await act(() =>
              queryClient.invalidateQueries({ queryKey: ["routes", 300] }),
            );
            await screen.findByText("This route isn't available");
          },
        ],
        [
          "a route left without stops",
          ({ queryClient }) =>
            act(async () => {
              queryClient.setQueryData(["routes", 300], {
                ...route,
                stops: [],
              });
            }),
        ],
      ])("is cancelled by %s", async (_name, leave) => {
        const view = await waitInMapy();
        expect(view.signal.aborted).toBe(false);

        await leave(view);

        await waitFor(() => expect(view.signal.aborted).toBe(true));
      });

      it("leaves the popup opened again alone when a cancelled wait ends", async () => {
        const { finish } = await waitInMapy();
        await pressButton("Close");
        await pressButton(/Open in maps/);

        await finish();

        expect(screen.getByTestId("open-in-maps-popup")).toBeOnTheScreen();
        expect(
          screen.getByRole("button", { name: "Mapy, Whole route · 2 stops" }),
        ).toBeEnabled();
      });
    });

    it("closes the map apps popup without opening an app", async () => {
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));

      expect(screen.queryByTestId("open-in-maps-popup")).not.toBeOnTheScreen();
      expect(openRouteInMaps).not.toHaveBeenCalled();
    });

    it("navigates to one stop, also on a finished route that can't be edited", async () => {
      const finishedRoute = {
        ...route,
        canEdit: false,
        completion: makeCompletion(),
      };
      await renderScreen({ route: finishedRoute, routeApps: [] });

      await fireEvent.press(
        screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
      );
      await fireEvent.press(screen.getByRole("button", { name: /Navigate/ }));

      expect(openStopInMaps).toHaveBeenCalledWith(
        route.stops[0].place,
        route.travelMode,
      );
      expect(
        screen.getByRole("button", { name: "Dismiss place details" }),
      ).toBeOnTheScreen();
    });

    it("offers no navigation when no app can open a stop", async () => {
      await renderScreen({ canOpenStop: false });

      await fireEvent.press(
        screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
      );

      expect(
        screen.queryByRole("button", { name: /Navigate/ }),
      ).not.toBeOnTheScreen();
    });

    it("always shows the button, and only the rows depend on the apps", async () => {
      await renderScreen({ routeApps: [], canOpenStop: false });

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      expect(screen.getByTestId("map-app-gpx")).toBeOnTheScreen();
      expect(screen.queryByTestId("map-app-google")).not.toBeOnTheScreen();
      expect(screen.queryByTestId("map-app-stops")).not.toBeOnTheScreen();

      jest.mocked(getMapSupport).mockResolvedValue({
        routeApps: ["google"],
        canOpenStop: true,
      });
      await returnToApp();
      expect(await screen.findByTestId("map-app-google")).toBeOnTheScreen();
      expect(screen.getByTestId("map-app-stops")).toBeOnTheScreen();
      expect(screen.getByTestId("map-app-gpx")).toBeOnTheScreen();
    });

    it("offers no maps for a route without stops", async () => {
      await renderScreen({ route: { ...route, stops: [] } });

      expect(
        screen.queryByRole("button", { name: /Open in maps/ }),
      ).not.toBeOnTheScreen();
    });

    it("exports the route and closes the popup only after the save", async () => {
      let finishSave = () => {};
      jest.mocked(saveGpx).mockReturnValue(
        new Promise((resolve) => {
          finishSave = resolve;
        }),
      );
      const readyRoute = { ...route, path: makeReadyPath() };
      await renderScreen({ route: readyRoute });

      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Export GPX, Stops and path · 2 stops",
        }),
      );

      expect(saveGpx).toHaveBeenCalledWith(readyRoute);
      expect(screen.getByTestId("open-in-maps-popup")).toBeOnTheScreen();

      await act(async () => finishSave());
      expect(screen.queryByTestId("open-in-maps-popup")).not.toBeOnTheScreen();
    });

    it.each(["NONE", "PENDING", "NO_ROUTE", "UNAVAILABLE"] as const)(
      "exports only the stops while the path is %s",
      async (status) => {
        await renderScreen({
          route: {
            ...route,
            canEdit: false,
            completion: makeCompletion(),
            stops: [stops[0]],
            path: makeEmptyPath(status),
          },
          routeApps: [],
          canOpenStop: false,
        });

        await fireEvent.press(
          screen.getByRole("button", { name: /Open in maps/ }),
        );

        expect(
          screen.getByRole("button", {
            name: "Export GPX, Stops only · 1 stop",
          }),
        ).toBeEnabled();
      },
    );

    it("selects a stop from the list and removes it", async () => {
      jest.mocked(removeRouteStop).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
      );
      expect(cameraRefMethods.easeTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [21.0, 52.2] }),
      );
      await fireEvent.press(screen.getByRole("button", { name: /Remove/ }));

      await waitFor(() =>
        expect(removeRouteStop).toHaveBeenCalledWith(300, 401),
      );
      expect(
        screen.queryByRole("button", { name: /Remove/ }),
      ).not.toBeOnTheScreen();
    });

    it("saves a new stop order", async () => {
      jest.mocked(reorderRouteStops).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      await act(async () => {
        mockGridProps.current!.onDragEnd!({
          key: "402",
          fromIndex: 1,
          toIndex: 0,
          indexToKey: ["402", "401"],
          keyToIndex: { 402: 0, 401: 1 },
          data: [stops[1], stops[0]],
        });
      });

      await waitFor(() =>
        expect(reorderRouteStops).toHaveBeenCalledWith(300, [402, 401]),
      );
    });

    it("retries a path that could not be loaded", async () => {
      jest.mocked(retryRoutePath).mockReturnValue(new Promise(() => {}));
      await renderScreen({
        route: { ...route, path: makeEmptyPath("UNAVAILABLE") },
      });

      await fireEvent.press(screen.getByRole("button", { name: /Try again/ }));

      await waitFor(() => expect(retryRoutePath).toHaveBeenCalledWith(300));
    });

    it("retries a path the server has been calculating for too long", async () => {
      jest.mocked(retryRoutePath).mockReturnValue(new Promise(() => {}));
      await renderScreen({
        route: {
          ...route,
          path: makeEmptyPath("PENDING"),
          updatedAt: "2020-01-01T00:00:00Z",
        },
      });

      await waitFor(() => expect(retryRoutePath).toHaveBeenCalledWith(300));
    });

    it("opens the route options and goes back after deleting", async () => {
      jest.mocked(deleteRoute).mockResolvedValue(axiosResponse(undefined));
      await saveRouteProgress(300, [401]);
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Route options" }),
      );
      await fireEvent.press(
        screen.getByRole("menuitem", { name: /Delete route/ }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: /Delete route/ }),
      );

      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      await expect(getRouteProgress(300)).resolves.toBeNull();
    });

    it("closes the route options", async () => {
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Route options" }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));

      expect(screen.queryByRole("menuitem")).not.toBeOnTheScreen();
    });
  });

  describe("stop by stop", () => {
    const threeStops = [
      ...stops,
      makeRouteStop({ id: 403, place: makePlace({ name: "Barbican" }) }),
    ];
    const longRoute = { ...route, stops: threeStops };

    async function chooseStopByStop(meta = "Works with any map app") {
      await fireEvent.press(
        screen.getByRole("button", { name: /Open in maps/ }),
      );
      const row = await screen.findByRole("button", {
        name: `Stop by stop, ${meta}`,
        disabled: false,
      });
      await fireEvent.press(row);
    }

    let passedMs = 0;
    beforeEach(() => {
      jest
        .spyOn(performance, "now")
        .mockImplementation(() => Date.now() + passedMs);
    });

    const press = (name: string | RegExp) => {
      passedMs += 1000;
      return fireEvent.press(screen.getByRole("button", { name }));
    };

    it("opens the first stop, then moves on with I'm here and Skip", async () => {
      await renderScreen({ route: longRoute });
      expect(screen.queryByTestId("next-stop-card")).not.toBeOnTheScreen();

      await chooseStopByStop();

      expect(openStopInMaps).toHaveBeenCalledWith(
        threeStops[0].place,
        "WALKING",
      );
      expect(screen.queryByTestId("open-in-maps-popup")).not.toBeOnTheScreen();
      expect(
        await screen.findByLabelText("Next: stop 1 of 3, Palace of Culture"),
      ).toBeOnTheScreen();
      expect(openStopInMaps).toHaveBeenCalledTimes(1);

      await press("I'm here");
      expect(
        await screen.findByLabelText("Next: stop 2 of 3, Old Town"),
      ).toBeOnTheScreen();
      await press("Skip");
      expect(
        await screen.findByLabelText("Next: stop 3 of 3, Barbican"),
      ).toBeOnTheScreen();
      await expect(getRouteProgress(300)).resolves.toEqual([401, 402]);
      expect(openStopInMaps).toHaveBeenCalledTimes(1);
    });

    it("moves on by one stop on a double tap", async () => {
      await saveRouteProgress(300, []);
      await renderScreen({ route: longRoute });
      await screen.findByLabelText("Next: stop 1 of 3, Palace of Culture");

      await press("I'm here");
      await screen.findByLabelText("Next: stop 2 of 3, Old Town");
      await fireEvent.press(screen.getByRole("button", { name: "I'm here" }));

      await expect(getRouteProgress(300)).resolves.toEqual([401]);
    });

    describe("close to a stop", () => {
      const METERS_PER_DEGREE = 111_195;
      const NEXT_LABEL = "Next: stop 1 of 3, Palace of Culture";
      const NEAR_LABEL =
        "Looks like you're here, stop 1 of 3, Palace of Culture";

      let listeners: ((position: GeolocationPosition) => void)[] = [];
      beforeEach(() => {
        listeners = [];
        LocationManager.addListener.mockImplementation((listener) => {
          listeners.push(listener);
        });
        LocationManager.removeListener.mockImplementation((listener) => {
          listeners = listeners.filter((other) => other !== listener);
        });
      });

      const makeReading = ({ meters = 0, accuracy = 5, age = 0 }) => {
        const { latitude, longitude } = threeStops[0].place;
        const position = mockPosition(
          longitude,
          latitude + meters / METERS_PER_DEGREE,
        );
        return {
          coords: { ...position.coords, accuracy },
          timestamp: Date.now() - age,
        };
      };

      const sendReading = (reading: GeolocationPosition) =>
        act(async () => listeners.forEach((listener) => listener(reading)));

      async function renderFirstStop() {
        await saveRouteProgress(300, []);
        await renderScreen({ route: longRoute });
        await screen.findByLabelText(NEXT_LABEL);
      }

      it("suggests the stop, but only I'm here moves on", async () => {
        await renderFirstStop();

        await sendReading(makeReading({ meters: 95 }));
        expect(screen.getByLabelText(NEAR_LABEL)).toBeOnTheScreen();
        await expect(getRouteProgress(300)).resolves.toEqual([]);

        await press("I'm here");
        expect(
          await screen.findByLabelText("Next: stop 2 of 3, Old Town"),
        ).toBeOnTheScreen();
        await sendReading(makeReading({ meters: 95 }));
        expect(
          screen.getByLabelText("Next: stop 2 of 3, Old Town"),
        ).toBeOnTheScreen();
      });

      it.each([
        ["too far", { meters: 105 }],
        ["not accurate enough", { accuracy: 101 }],
        ["too old", { age: 61_000 }],
      ])("ignores a reading that is %s", async (_label, reading) => {
        await renderFirstStop();
        await sendReading(makeReading({}));
        expect(screen.getByLabelText(NEAR_LABEL)).toBeOnTheScreen();

        await sendReading(makeReading(reading));

        expect(screen.getByLabelText(NEXT_LABEL)).toBeOnTheScreen();
      });

      it("drops the suggestion when no new reading comes", async () => {
        await renderFirstStop();

        await sendReading(makeReading({ age: 59_000 }));
        expect(screen.getByLabelText(NEAR_LABEL)).toBeOnTheScreen();

        expect(
          await screen.findByLabelText(NEXT_LABEL, {}, { timeout: 4000 }),
        ).toBeOnTheScreen();
      });

      it("reads the last known position on return to the app", async () => {
        const appStateListeners: ((status: AppStateStatus) => void)[] = [];
        jest
          .spyOn(AppState, "addEventListener")
          .mockImplementation((_type, listener) => {
            appStateListeners.push(listener);
            return { remove: jest.fn() } as never;
          });
        const returnWith = (reading: GeolocationPosition) =>
          act(async () => {
            LocationManager.getCurrentPosition.mockResolvedValue(reading);
            appStateListeners.forEach((listener) => listener("active"));
          });
        await renderFirstStop();

        await returnWith(makeReading({ meters: 50 }));
        expect(screen.getByLabelText(NEAR_LABEL)).toBeOnTheScreen();

        await returnWith(makeReading({ meters: 300 }));
        expect(screen.getByLabelText(NEXT_LABEL)).toBeOnTheScreen();
      });

      it("reads iPhone timestamps in seconds", async () => {
        jest.replaceProperty(Platform, "OS", "ios");
        await renderFirstStop();
        const inSeconds = (reading: GeolocationPosition) => ({
          ...reading,
          timestamp: reading.timestamp / 1000,
        });

        await sendReading(inSeconds(makeReading({})));
        expect(screen.getByLabelText(NEAR_LABEL)).toBeOnTheScreen();
        await sendReading(inSeconds(makeReading({ age: 61_000 })));
        expect(screen.getByLabelText(NEXT_LABEL)).toBeOnTheScreen();
      });

      it("listens only while a stop is next, without asking for permission", async () => {
        await renderFirstStop();
        expect(listeners).toHaveLength(1);

        await press("End stop by stop");

        await waitFor(() => expect(listeners).toHaveLength(0));
        expect(LocationManager.requestPermissions).not.toHaveBeenCalled();
      });
    });

    it("offers to finish the route after the last stop", async () => {
      await saveRouteProgress(300, [401]);
      await renderScreen();
      await screen.findByLabelText("Next: stop 2 of 2, Old Town");

      await press("I'm here");
      expect(
        await screen.findByLabelText("That was the last stop"),
      ).toBeOnTheScreen();
      await expect(getRouteProgress(300)).resolves.toEqual([401, 402]);
      await press("Mark route as done");

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]/done",
        params: { routeId: "300" },
      });
    });

    it.each<[string, Partial<RouteResponse>]>([
      ["read-only", { canEdit: false }],
      ["finished", { completion: makeCompletion() }],
      ["one-stop", { stops: [stops[1]] }],
    ])("ends after the last stop of a %s route", async (_label, changes) => {
      await saveRouteProgress(300, [401]);
      await renderScreen({ route: { ...route, ...changes } });
      await screen.findByLabelText(/^Next: .*Old Town$/);

      await press("Skip");

      await waitFor(() =>
        expect(screen.queryByTestId("next-stop-card")).not.toBeOnTheScreen(),
      );
      await expect(getRouteProgress(300)).resolves.toBeNull();
    });

    it("continues when a stop is added after the last one", async () => {
      await saveRouteProgress(300, [401, 402]);
      const { queryClient } = await renderScreen();
      await screen.findByLabelText("That was the last stop");

      await act(async () => {
        queryClient.setQueryData(["routes", 300], longRoute);
      });

      expect(
        await screen.findByLabelText("Next: stop 3 of 3, Barbican"),
      ).toBeOnTheScreen();
    });

    it("starts again from the first stop after the last one", async () => {
      await saveRouteProgress(300, [401, 402]);
      await renderScreen();
      await screen.findByLabelText("That was the last stop");

      await chooseStopByStop();

      expect(
        await screen.findByLabelText("Next: stop 1 of 2, Palace of Culture"),
      ).toBeOnTheScreen();
      expect(openStopInMaps).toHaveBeenCalledWith(stops[0].place, "WALKING");
    });

    it("opens the current stop again without changing the progress", async () => {
      await saveRouteProgress(300, [401]);
      await renderScreen({ route: longRoute });
      await screen.findByLabelText("Next: stop 2 of 3, Old Town");

      await press("Navigate");
      await chooseStopByStop("Next: stop 2 of 3");

      expect(jest.mocked(openStopInMaps).mock.calls).toEqual([
        [threeStops[1].place, "WALKING"],
        [threeStops[1].place, "WALKING"],
      ]);
      expect(
        screen.getByLabelText("Next: stop 2 of 3, Old Town"),
      ).toBeOnTheScreen();
      await expect(getRouteProgress(300)).resolves.toEqual([401]);
    });

    it("ends with the close button", async () => {
      await saveRouteProgress(300, [401]);
      await renderScreen();
      await screen.findByTestId("next-stop-card");

      await press("End stop by stop");

      await waitFor(() =>
        expect(screen.queryByTestId("next-stop-card")).not.toBeOnTheScreen(),
      );
      await expect(getRouteProgress(300)).resolves.toBeNull();
    });

    it("waits for the saved progress before it can start", async () => {
      await saveRouteProgress(300, [401]);
      let finishRead!: (value: string) => void;
      jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(
        new Promise((resolve) => {
          finishRead = resolve;
        }),
      );
      await renderScreen({ route: longRoute });
      expect(AsyncStorage.getItem).toHaveBeenCalledWith(
        "@shmap:route-progress/300",
      );

      await press(/Open in maps/);
      expect(
        screen.getByRole("button", { name: /^Stop by stop/ }),
      ).toBeDisabled();
      await press(/^Stop by stop/);
      expect(openStopInMaps).not.toHaveBeenCalled();

      await act(async () => finishRead("[401]"));
      const row = await screen.findByRole("button", {
        name: "Stop by stop, Next: stop 2 of 3",
        disabled: false,
      });
      await fireEvent.press(row);

      expect(openStopInMaps).toHaveBeenCalledWith(
        threeStops[1].place,
        "WALKING",
      );
      await expect(getRouteProgress(300)).resolves.toEqual([401]);
    });

    it("doesn't start when no map app opens", async () => {
      jest.mocked(openStopInMaps).mockResolvedValue(false);
      await renderScreen();

      await chooseStopByStop();
      await waitFor(() => expect(openStopInMaps).toHaveBeenCalled());

      expect(screen.queryByTestId("next-stop-card")).not.toBeOnTheScreen();
      await expect(getRouteProgress(300)).resolves.toBeNull();
    });

    it("follows changes other people make to the route", async () => {
      await saveRouteProgress(300, [401]);
      const { queryClient } = await renderScreen({ route: longRoute });
      await screen.findByLabelText("Next: stop 2 of 3, Old Town");
      const showStops = (next: RouteStopResponse[]) =>
        act(async () => {
          queryClient.setQueryData(["routes", 300], {
            ...longRoute,
            stops: next,
          });
        });
      const [first, second, third] = threeStops;
      const added = makeRouteStop({
        id: 404,
        place: makePlace({ name: "Citadel" }),
      });

      await showStops([third, first, second]);
      expect(
        await screen.findByLabelText("Next: stop 1 of 3, Barbican"),
      ).toBeOnTheScreen();
      await showStops([first, second]);
      expect(
        await screen.findByLabelText("Next: stop 2 of 2, Old Town"),
      ).toBeOnTheScreen();
      await showStops([added, first, second]);
      expect(
        await screen.findByLabelText("Next: stop 1 of 3, Citadel"),
      ).toBeOnTheScreen();
    });

    it("works on a finished route that can't be edited, without Google Maps", async () => {
      await renderScreen({
        route: { ...route, canEdit: false, completion: makeCompletion() },
        routeApps: [],
      });

      await chooseStopByStop();

      expect(
        await screen.findByLabelText("Next: stop 1 of 2, Palace of Culture"),
      ).toBeOnTheScreen();
    });

    it("opens a route with more than 10 stops, which can also be exported", async () => {
      const twelveStops = Array.from({ length: 12 }, (_, index) =>
        makeRouteStop({
          id: 500 + index,
          place: makePlace({ name: `Place ${index + 1}` }),
        }),
      );
      await saveRouteProgress(
        300,
        twelveStops.slice(0, 10).map(({ id }) => id),
      );
      await renderScreen({ route: { ...route, stops: twelveStops } });
      await screen.findByLabelText("Next: stop 11 of 12, Place 11");

      await press(/Open in maps/);

      expect(
        screen.getByRole("button", { name: "Google Maps, Up to 10 stops" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", {
          name: "Stop by stop, Next: stop 11 of 12",
        }),
      ).toBeEnabled();
      expect(
        screen.getByRole("button", {
          name: "Export GPX, Stops only · 12 stops",
        }),
      ).toBeEnabled();
    });

    it("keeps the card without Navigate when no app can open a stop", async () => {
      await saveRouteProgress(300, []);
      await renderScreen({ canOpenStop: false });
      await screen.findByTestId("next-stop-card");

      expect(
        screen.queryByRole("button", { name: "Navigate" }),
      ).not.toBeOnTheScreen();
      await press(/Open in maps/);
      expect(screen.queryByTestId("map-app-stops")).not.toBeOnTheScreen();
    });
  });

  describe("suggestions", () => {
    it("opens the suggestions, fits the map and selects one on the map", async () => {
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: /Suggestions · 1/ }),
      );

      expect(screen.getByText("1 of 2 people picked")).toBeOnTheScreen();
      expect(cameraRefMethods.fitBounds).toHaveBeenCalledTimes(1);
      await fireEvent.press(
        screen.getByTestId("maplibre.ViewAnnotation.suggestion-701"),
      );
      expect(screen.getByText("Why AI picked it")).toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Back to suggestions" }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Close suggestions" }),
      );

      expect(
        screen.queryByTestId("maplibre.ViewAnnotation.suggestion-701"),
      ).not.toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: /Add place/ }),
      ).toBeOnTheScreen();
    });

    it("refits the map after new suggestions arrive", async () => {
      jest
        .mocked(suggestRoutePlaces)
        .mockResolvedValue(axiosResponse(suggestionSet));
      await renderScreen();
      await fireEvent.press(
        screen.getByRole("button", { name: /Suggestions · 1/ }),
      );

      await fireEvent.press(
        screen.getByRole("button", { name: /Ask AI for places/ }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Suggest" }));

      await waitFor(() =>
        expect(cameraRefMethods.fitBounds).toHaveBeenCalledTimes(2),
      );
    });

    it("closes the suggestions when a stop is picked on the map", async () => {
      await renderScreen();
      await fireEvent.press(
        screen.getByRole("button", { name: /Suggestions · 1/ }),
      );

      await fireEvent.press(
        screen.getByTestId("maplibre.ViewAnnotation.stop-402"),
      );

      expect(screen.queryByText("Close suggestions")).not.toBeOnTheScreen();
      expect(screen.getByText("Old Town")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Dismiss place details" }),
      ).toBeOnTheScreen();
    });

    it("offers suggestions without a member count when the chat is unknown", async () => {
      await renderScreen({ route: { ...route, chatId: null } });

      await fireEvent.press(
        screen.getByRole("button", { name: /Suggestions/ }),
      );

      expect(screen.getByText("1 picked")).toBeOnTheScreen();
    });
  });

  describe("limited access", () => {
    it("shows a finished route without planning actions", async () => {
      const onEdit = { ...route, completion: makeCompletion() };
      await renderScreen({ route: onEdit });

      expect(
        screen.queryByRole("button", { name: /Add place/ }),
      ).not.toBeOnTheScreen();
      expect(screen.getByRole("tab", { name: "Driving" })).toBeDisabled();
      expect(screen.queryByLabelText("Drag to reorder")).not.toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Edit finished route details" }),
      );
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]/done",
        params: { routeId: "300" },
      });

      await fireEvent.press(
        screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
      );
      expect(
        screen.queryByRole("button", { name: /Remove/ }),
      ).not.toBeOnTheScreen();
    });

    it("tells a former friend they can only look at the route", async () => {
      await renderScreen({ route: { ...route, canEdit: false } });

      expect(
        await screen.findByText("You're no longer friends"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("You can still see this route."),
      ).toBeOnTheScreen();
    });

    it.each([
      [
        "a group chat",
        makeChat({
          id: 50,
          type: "GROUP",
          name: "Crew",
          members: [anna],
        } as Partial<ChatResponse>),
      ],
      [
        "a chat without the other member",
        makeChat({ id: 50, type: "DIRECT", name: null, members: [] }),
      ],
    ])("shows no friendship notice in %s", async (_label, otherChat) => {
      await renderScreen({
        route: { ...route, canEdit: false },
        chat: otherChat,
      });

      await waitFor(() => expect(getChat).toHaveBeenCalled());
      expect(
        screen.queryByText("You're no longer friends"),
      ).not.toBeOnTheScreen();
    });

    it("shows an outsider's view without chat, suggestions or options", async () => {
      await renderScreen({
        route: { ...route, chatId: null, member: false, canEdit: false },
      });

      expect(
        screen.getByRole("heading", { name: "Old Town walk" }),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Route options" }),
      ).not.toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /Suggestions/ }),
      ).not.toBeOnTheScreen();
      expect(getChat).not.toHaveBeenCalled();
      expect(getRouteSuggestions).not.toHaveBeenCalled();
    });

    it("offers no path retry to outsiders", async () => {
      await renderScreen({
        route: { ...route, member: false, path: makeEmptyPath("UNAVAILABLE") },
      });

      expect(screen.getByText("Couldn't load the path")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /Try again/ }),
      ).not.toBeOnTheScreen();
    });
  });
});
