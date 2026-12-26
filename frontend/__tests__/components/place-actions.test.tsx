import { Share } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";

import {
  copyPlace,
  copyText,
  CopyPlaceButton,
  openSendPlace,
  sharePlace,
  SharePlaceButton,
  SendPlaceButton,
} from "@/components/place-actions";
import * as Clipboard from "expo-clipboard";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { getPlaceCopyText } from "@/lib/place-format";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

const place: PlaceDetails = {
  id: "N123",
  name: "Palace of Culture",
  displayName: "Warszawa, Poland",
  category: "Attraction",
  osmKey: "tourism",
  osmValue: "attraction",
  street: "plac Defilad",
  housenumber: "1",
  city: "Warszawa",
  postcode: "00-901",
  country: "Poland",
  latitude: 52.2319,
  longitude: 21.0067,
};

describe("openSendPlace", () => {
  it("opens the send-place screen with the place as a chat place", () => {
    openSendPlace(place);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/send-place",
      params: {
        place: JSON.stringify({
          osmId: "N123",
          name: "Palace of Culture",
          address: "plac Defilad 1, Warszawa",
          osmKey: "tourism",
          osmValue: "attraction",
          latitude: 52.2319,
          longitude: 21.0067,
        }),
      },
    });
  });
});

// copyText loads expo-clipboard lazily with import(); test/babel-dynamic-import.js lets
// Jest resolve it through the module registry, so this file's mock applies.
describe("copyText / copyPlace", () => {
  beforeEach(() => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
  });

  it("copies the text and confirms with a toast", async () => {
    await copyText("hello");

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("hello");
    expect(toast.success).toHaveBeenCalledWith("Copied to clipboard");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows an error toast and warns when the clipboard module fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("Cannot find native module 'ExpoClipboard'");
    jest.mocked(Clipboard.setStringAsync).mockRejectedValue(failure);

    await copyText("hello");

    expect(toast.error).toHaveBeenCalledWith("Clipboard requires app rebuild");
    expect(toast.success).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      "expo-clipboard native module missing. Rebuild your app.",
      failure,
    );
  });

  it("copyPlace copies the place's copy text", async () => {
    await copyPlace(place);

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      getPlaceCopyText(place),
    );
    expect(toast.success).toHaveBeenCalledWith("Copied to clipboard");
  });
});

describe("sharePlace", () => {
  it("opens the share sheet with the place text and name", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });

    await sharePlace(place);

    expect(share).toHaveBeenCalledWith({
      message:
        "Palace of Culture\nplac Defilad 1\nWarszawa, 00-901, Poland\nCoordinates: 52.23190, 21.00670\n" +
        "https://www.openstreetmap.org/?mlat=52.2319&mlon=21.0067&zoom=17",
      title: "Palace of Culture",
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stays quiet when the user cancels sharing", async () => {
    jest
      .spyOn(Share, "share")
      .mockRejectedValue(new Error("User did not share"));

    await sharePlace(place);

    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows an error toast when sharing fails", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("No activity"));

    await sharePlace(place);

    expect(toast.error).toHaveBeenCalledWith("Unable to share");
  });

  it("ignores values thrown that are not errors", async () => {
    jest.spyOn(Share, "share").mockRejectedValue("cancelled");

    await sharePlace(place);

    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("place action buttons", () => {
  it("copies the place from the Copy button", async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    await renderWithProviders(<CopyPlaceButton place={place} />);

    expect(screen.getByText("Copy")).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Copy place info" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Copied to clipboard"),
    );
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      getPlaceCopyText(place),
    );
  });

  it("shares the place from the Share button", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await renderWithProviders(<SharePlaceButton place={place} />);

    expect(screen.getByText("Share")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Share place" }));

    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Palace of Culture" }),
    );
  });

  it("shows a Send button by default", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<SendPlaceButton onPress={onPress} />);

    expect(screen.getByText("Send")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses a custom label and can be disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <SendPlaceButton label="Add stop" disabled onPress={onPress} />,
    );

    const button = screen.getByRole("button", { name: "Add stop" });
    expect(button).toBeDisabled();
    await fireEvent.press(button);

    expect(onPress).not.toHaveBeenCalled();
  });
});
