import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { fireEvent, screen } from "@testing-library/react-native";

import { PlaceMessageCard } from "@/components/chats/place-message-card";
import { makePlace } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  hostsWithClass,
  imageUris,
  ioniconGlyph,
} from "./chats.helpers";

describe("PlaceMessageCard", () => {
  it("shows an incoming place with a static map, address and time", async () => {
    await renderWithProviders(
      <PlaceMessageCard place={makePlace()} time="10:00" isMine={false} />,
    );

    await screen.findByText(/OpenStreetMap/);
    expect(imageUris()).toEqual(["file:///static-map.png"]);
    expect(StaticMapImageManager.createImage).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [21.0067, 52.2319],
        width: 256,
        height: 128,
      }),
    );
    expect(screen.getByText("Palace of Culture")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-in-foreground"),
    );
    expect(screen.getByText("plac Defilad 1, Warszawa")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-in-muted"),
    );
    expect(screen.getByText("Show on map")).toBeOnTheScreen();
    expect(screen.getByText("10:00")).toBeOnTheScreen();
    expect(hostsWithClass("bg-bubble-in")).toHaveLength(1);
    expect(screen.queryByLabelText("Sending")).not.toBeOnTheScreen();
  });

  it("shows my place without an address in the outgoing style", async () => {
    await renderWithProviders(
      <PlaceMessageCard
        place={makePlace({ address: null })}
        time="10:05"
        isMine
      />,
    );

    await screen.findByText(/OpenStreetMap/);
    expect(screen.getByText("Palace of Culture")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-out-foreground"),
    );
    expect(
      screen.queryByText("plac Defilad 1, Warszawa"),
    ).not.toBeOnTheScreen();
    expect(screen.getByText("10:05")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-out-muted"),
    );
    expect(hostsWithClass("bg-bubble-out")).toHaveLength(1);
  });

  it("shows a clock while the place is being sent", async () => {
    await renderWithProviders(
      <PlaceMessageCard place={makePlace()} isMine isPending />,
    );

    await screen.findByText(/OpenStreetMap/);
    expect(screen.getByLabelText("Sending")).toBeOnTheScreen();
    expect(hostsWithClass("opacity-60")).toHaveLength(1);
  });

  it("shows the retry hint when sending failed", async () => {
    await renderWithProviders(
      <PlaceMessageCard place={makePlace()} isMine isPending isFailed />,
    );

    await screen.findByText(/OpenStreetMap/);
    expect(screen.getByText("Not sent · Tap to retry")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Sending")).not.toBeOnTheScreen();
    expect(hostsWithClass("bg-bubble-out")[0]).toHaveProp(
      "className",
      expect.stringContaining("opacity-80"),
    );
  });

  it("shows a map icon when the static map cannot be created", async () => {
    jest
      .mocked(StaticMapImageManager.createImage)
      .mockRejectedValue(new Error("no style"));
    await renderWithProviders(
      <PlaceMessageCard place={makePlace()} time="10:00" isMine={false} />,
      { queryClient: createChatsQueryClient() },
    );

    expect(
      await screen.findByText(ioniconGlyph("map-outline")),
    ).toBeOnTheScreen();
    expect(imageUris()).toEqual([]);
  });

  it("links the sender name to their profile", async () => {
    const onSenderPress = jest.fn();
    await renderWithProviders(
      <PlaceMessageCard
        place={makePlace()}
        isMine={false}
        senderName="Anna Nowak"
        onSenderPress={onSenderPress}
      />,
    );

    await screen.findByText(/OpenStreetMap/);
    const sender = screen.getByRole("button", { name: "Anna Nowak" });
    expect(screen.getByHintText("Opens their profile")).toBe(sender);
    await fireEvent.press(sender);
    expect(onSenderPress).toHaveBeenCalledTimes(1);
  });

  it("shows the sender name as plain text without a handler", async () => {
    await renderWithProviders(
      <PlaceMessageCard
        place={makePlace()}
        isMine={false}
        senderName="Anna Nowak"
      />,
    );

    await screen.findByText(/OpenStreetMap/);
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });
});
