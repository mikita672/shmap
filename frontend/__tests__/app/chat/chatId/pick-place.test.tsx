import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import PickPlaceScreen from "@/app/chat/[chatId]/pick-place";
import { PlaceMap } from "@/components/place-map";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { getChat, sendChatMessage } from "@/lib/api/chats";
import { toChatPlace } from "@/lib/chat-place";
import {
  axiosResponse,
  makeChat,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { settleAsyncWork } from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "client-1") }));
// PlaceMap is the full MapLibre map with search, reverse geocoding and a bottom sheet (tested
// on its own). This stand-in renders the sheet actions for a picked place, which is all the
// screen adds to it.
jest.mock("@/components/place-map", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const picked = {
    id: "N555",
    name: "Old Town Market Place",
    displayName: "Rynek Starego Miasta, Warszawa",
    category: "Square",
    street: "Rynek Starego Miasta",
    city: "Warszawa",
    latitude: 52.2497,
    longitude: 21.0122,
  };
  return {
    mockPickedPlace: picked,
    PlaceMap: jest.fn(
      (props: {
        renderActions?: (place: typeof picked) => React.ReactNode;
        renderPrimaryAction?: (place: typeof picked) => React.ReactNode;
      }) =>
        React.createElement(
          View,
          { testID: "place-map" },
          props.renderPrimaryAction?.(picked),
          props.renderActions?.(picked),
        ),
    ),
  };
});

const pickedPlace = (
  jest.requireMock("@/components/place-map") as {
    mockPickedPlace: PlaceDetails;
  }
).mockPickedPlace;

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "51" });
  jest
    .mocked(sendChatMessage)
    .mockResolvedValue(axiosResponse(makeTextMessage()));
});

describe("PickPlaceScreen", () => {
  it("shows a map that opens the sheet expanded, with a back button", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<PickPlaceScreen />);

    expect(screen.getByTestId("place-map")).toBeOnTheScreen();
    expect(jest.mocked(PlaceMap).mock.lastCall![0]).toEqual(
      expect.objectContaining({ leading: "back", sheetOpensExpanded: true }),
    );
    expect(getChat).toHaveBeenCalledWith(51);
  });

  it("labels the send button with the group name and sends the picked place", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(
          makeChat({ id: 51, type: "GROUP", name: "Weekend crew" }),
        ),
      );
    await renderWithProviders(<PickPlaceScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Send to Weekend crew" }),
    );

    expect(sendChatMessage).toHaveBeenCalledWith(51, {
      place: toChatPlace(pickedPlace),
      clientId: "client-1",
    });
    expect(router.back).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
  });

  it("uses the other person's first name in a direct chat", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(
          makeChat({ id: 51, members: [makeUser({ firstName: "Anna" })] }),
        ),
      );
    await renderWithProviders(<PickPlaceScreen />);

    expect(
      await screen.findByRole("button", { name: "Send to Anna" }),
    ).toBeOnTheScreen();
  });

  it("falls back to a plain Send label while the chat loads", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<PickPlaceScreen />);

    expect(screen.getByRole("button", { name: "Send" })).toBeOnTheScreen();
  });

  it("falls back to a plain Send label for a direct chat without the other member", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51, members: [] })));
    const { queryClient } = await renderWithProviders(<PickPlaceScreen />);

    await waitFor(() =>
      expect(queryClient.getQueryState(["chats", 51])?.status).toBe("success"),
    );
    await settleAsyncWork();
    expect(screen.getByRole("button", { name: "Send" })).toBeOnTheScreen();
  });
});
