import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import PlaceScreen from "@/app/chat/[chatId]/place";
import { PlaceMap } from "@/components/place-map";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { getChat } from "@/lib/api/chats";
import { getChatRoutes } from "@/lib/api/routes";
import { toChatPlace, toPlaceDetails } from "@/lib/chat-place";
import {
  axiosResponse,
  makeChat,
  makePlace,
  makeRouteSummary,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { settleAsyncWork } from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/routes");
// PlaceMap is the full MapLibre map with search, reverse geocoding and a bottom sheet (tested
// on its own). This stand-in renders the sheet actions for the place shown in the sheet, which
// is all the screen adds to it.
jest.mock("@/components/place-map", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const sheetPlace = {
    id: "N123",
    name: "Palace of Culture",
    displayName: "plac Defilad 1, Warszawa",
    category: "Attraction",
    osmKey: "tourism",
    osmValue: "attraction",
    latitude: 52.2319,
    longitude: 21.0067,
  };
  return {
    mockSheetPlace: sheetPlace,
    PlaceMap: jest.fn(
      (props: {
        renderActions?: (place: typeof sheetPlace) => React.ReactNode;
        renderPrimaryAction?: (place: typeof sheetPlace) => React.ReactNode;
      }) =>
        React.createElement(
          View,
          { testID: "place-map" },
          props.renderPrimaryAction?.(sheetPlace),
          props.renderActions?.(sheetPlace),
        ),
    ),
  };
});

const sheetPlace = (
  jest.requireMock("@/components/place-map") as { mockSheetPlace: PlaceDetails }
).mockSheetPlace;
const place = makePlace();

beforeEach(() => {
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ chatId: "51", place: JSON.stringify(place) });
  jest.mocked(getChat).mockResolvedValue(axiosResponse(makeChat({ id: 51 })));
  jest
    .mocked(getChatRoutes)
    .mockResolvedValue(axiosResponse([makeRouteSummary()]));
});

describe("PlaceScreen", () => {
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("explains when the place in the link cannot be read", async () => {
    jest
      .mocked(useLocalSearchParams)
      .mockReturnValue({ chatId: "51", place: "{oops" });
    const { queryClient } = await renderWithProviders(<PlaceScreen />);

    expect(screen.getByRole("heading", { name: "Place" })).toBeOnTheScreen();
    expect(screen.getByText("This place couldn't be opened")).toBeOnTheScreen();
    expect(screen.getByText("Go back and try again.")).toBeOnTheScreen();
    expect(screen.queryByTestId("place-map")).not.toBeOnTheScreen();
    await waitFor(() =>
      expect(queryClient.getQueryState(["chats", 51])?.status).toBe("success"),
    );
    await settleAsyncWork();
  });

  it("opens the map on the place with send, copy and share actions", async () => {
    await renderWithProviders(<PlaceScreen />);

    expect(jest.mocked(PlaceMap).mock.lastCall![0]).toEqual(
      expect.objectContaining({
        initialPlace: toPlaceDetails(place),
        leading: "back",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Copy place info" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Share place" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/send-place",
      params: { place: JSON.stringify(toChatPlace(sheetPlace)) },
    });
    await screen.findByRole("button", { name: /Add to route/ });
  });

  it("adds the place to one of the chat's routes", async () => {
    await renderWithProviders(<PlaceScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /Add to route/ }),
    );

    // The route picker opens for the place shown in the sheet.
    expect(await screen.findByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getAllByText("Palace of Culture").length).toBeGreaterThan(0);
    expect(getChatRoutes).toHaveBeenCalledWith(51);

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByText("Old Town walk")).not.toBeOnTheScreen(),
    );
  });

  it("does not offer adding to a route in a read-only chat", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51, canSend: false })));
    const { queryClient } = await renderWithProviders(<PlaceScreen />);

    await waitFor(() =>
      expect(queryClient.getQueryState(["chats", 51])?.status).toBe("success"),
    );

    await settleAsyncWork();
    expect(
      screen.queryByRole("button", { name: /Add to route/ }),
    ).not.toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Send" })).toBeOnTheScreen();
  });

  it("does not offer adding to a route before the chat loads", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<PlaceScreen />);

    expect(
      screen.queryByRole("button", { name: /Add to route/ }),
    ).not.toBeOnTheScreen();
    expect(getChatRoutes).not.toHaveBeenCalled();
  });
});
