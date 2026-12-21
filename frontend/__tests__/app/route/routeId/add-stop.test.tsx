import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";

import AddStopScreen from "@/app/route/[routeId]/add-stop";
import type { PlaceMapProps } from "@/components/place-map";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { addRouteStop, getRoute } from "@/lib/api/routes";
import { takeRouteFocus } from "@/lib/route-focus";
import {
  axiosError,
  axiosResponse,
  makePlace,
  makeRoute,
  makeRouteStop,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

jest.mock("@/lib/api/routes");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

beforeEach(() => {
  jest.mocked(Crypto.randomUUID).mockReturnValue("client-1");
});

const mockPickedPlace: PlaceDetails = {
  id: "N900",
  name: "Barbican",
  displayName: "Nowomiejska 15, Warszawa",
  category: "Attraction",
  osmKey: "tourism",
  osmValue: "attraction",
  street: "Nowomiejska",
  housenumber: "15",
  city: "Warszawa",
  latitude: 52.2513,
  longitude: 21.0094,
};
const mockPlaceMapProps: { current: PlaceMapProps | null } = { current: null };

// PlaceMap is the whole search-and-pick map (search bar, geocoding, location, sheet) and
// is tested on its own. This stand-in shows the screen's map children and the actions it
// renders for a picked place.
jest.mock("@/components/place-map", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PlaceMap: (props: PlaceMapProps) => {
      mockPlaceMapProps.current = props;
      return (
        <View testID="place-map">
          {props.children}
          {props.renderActions?.(mockPickedPlace)}
        </View>
      );
    },
  };
});

const route = makeRoute({
  id: 300,
  name: "Old Town walk",
  stops: [makeRouteStop({ id: 401 })],
});

function renderScreen(seeded = true) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(["routes"], { retryDelay: 0 });
  if (seeded) {
    queryClient.setQueryData(["routes", 300], route);
    jest.mocked(getRoute).mockResolvedValue(axiosResponse(route));
  } else {
    jest.mocked(getRoute).mockReturnValue(new Promise(() => {}));
  }
  return renderWithProviders(<AddStopScreen />, { queryClient });
}

describe("AddStopScreen", () => {
  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ routeId: "300" });
  });

  afterEach(() => {
    takeRouteFocus(300);
  });

  it("opens the place map with a back button and the route's stops", async () => {
    await renderScreen();

    expect(mockPlaceMapProps.current).toMatchObject({
      leading: "back",
      sheetOpensExpanded: true,
    });
    expect(
      screen.getByTestId("maplibre.ViewAnnotation.stop-401"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: /Add to Old Town walk/ }),
    ).toBeEnabled();
  });

  it("adds the picked place, focuses it on the route and goes back", async () => {
    const added = makePlace({
      name: "Barbican",
      latitude: 52.2513,
      longitude: 21.0094,
    });
    jest.mocked(addRouteStop).mockResolvedValue(
      axiosResponse({
        ...route,
        stops: [...route.stops, makeRouteStop({ id: 402, place: added })],
      }),
    );
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /Add to Old Town walk/ }),
    );

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(addRouteStop).toHaveBeenCalledWith(
      300,
      {
        osmId: "N900",
        name: "Barbican",
        address: "Nowomiejska 15, Warszawa",
        osmKey: "tourism",
        osmValue: "attraction",
        latitude: 52.2513,
        longitude: 21.0094,
      },
      "client-1",
    );
    expect(takeRouteFocus(300)).toEqual([21.0094, 52.2513]);
  });

  it("focuses the picked place when another stop is last in the reply", async () => {
    jest.mocked(addRouteStop).mockResolvedValue(
      axiosResponse({
        ...route,
        stops: [
          ...route.stops,
          makeRouteStop({ place: makePlace({ latitude: 50, longitude: 19 }) }),
        ],
      }),
    );
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /Add to Old Town walk/ }),
    );

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(takeRouteFocus(300)).toEqual([21.0094, 52.2513]);
  });

  it("shows progress while adding", async () => {
    jest.mocked(addRouteStop).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /Add to Old Town walk/ }),
    );

    expect(
      await screen.findByRole("button", { name: /Adding…/ }),
    ).toBeDisabled();
  });

  it("stays when the place cannot be added", async () => {
    jest
      .mocked(addRouteStop)
      .mockRejectedValue(axiosError(409, { message: "Route is full" }));
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /Add to Old Town walk/ }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Add to Old Town walk/ }),
      ).toBeEnabled(),
    );
    expect(router.back).not.toHaveBeenCalled();
  });

  it("waits for the route before adding", async () => {
    await renderScreen(false);

    expect(screen.getByRole("button", { name: /Add to route/ })).toBeDisabled();
    expect(
      screen.queryByTestId(/maplibre\.ViewAnnotation\.stop-/),
    ).not.toBeOnTheScreen();
  });

  it("explains that a full route takes no more places", async () => {
    const full = {
      ...route,
      stops: Array.from({ length: 10 }, (_, index) =>
        makeRouteStop({ id: 500 + index }),
      ),
    };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["routes", 300], full);
    jest.mocked(getRoute).mockResolvedValue(axiosResponse(full));
    await renderWithProviders(<AddStopScreen />, { queryClient });

    expect(
      screen.getByRole("button", { name: "Route is full · 10 stops" }),
    ).toBeDisabled();
  });
});
