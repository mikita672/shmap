import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { screen } from "@testing-library/react-native";

import {
  RouteMapPlaceholder,
  RouteMapPreview,
} from "@/components/chats/route-map-preview";
import type { RouteMapShape } from "@/lib/route-map-image";
import { makeEmptyPath, makeReadyPath } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  imageUris,
  ioniconGlyph,
  settleAsyncWork,
} from "./chats.helpers";

const twoStops: RouteMapShape = {
  id: 300,
  stops: [
    { latitude: 52.2297, longitude: 21.0122 },
    { latitude: 52.2319, longitude: 21.0067 },
  ],
  path: makeReadyPath(),
};

describe("RouteMapPlaceholder", () => {
  // Inside the describe so it runs before the library cleanup: late query answers land in act().
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("is an empty box by default", async () => {
    await renderWithProviders(<RouteMapPlaceholder width={256} height={128} />);

    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
  });

  it("shows a map icon when asked", async () => {
    await renderWithProviders(
      <RouteMapPlaceholder
        width={256}
        height={128}
        showIcon
        className="rounded-[14px]"
      />,
    );

    expect(screen.getByText(ioniconGlyph("map-outline"))).toBeOnTheScreen();
  });
});

describe("RouteMapPreview", () => {
  it("shows the static route image with the map credit", async () => {
    await renderWithProviders(
      <RouteMapPreview route={twoStops} width={256} height={128} />,
    );

    expect(await screen.findByLabelText("Route map preview")).toBeOnTheScreen();
    expect(screen.getByText(/OpenStreetMap/)).toBeOnTheScreen();
    expect(imageUris()).toEqual(["file:///static-map.png"]);
    expect(StaticMapImageManager.createImage).toHaveBeenCalledWith(
      expect.objectContaining({
        bounds: expect.any(Array),
        width: 256,
        height: 128,
        output: "file",
        attribution: false,
      }),
    );
  });

  it("shows an empty placeholder for a route without stops", async () => {
    await renderWithProviders(
      <RouteMapPreview
        route={{ id: 301, stops: [], path: makeEmptyPath() }}
        width={256}
        height={128}
      />,
    );

    expect(screen.queryByLabelText("Route map preview")).not.toBeOnTheScreen();
    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
    expect(StaticMapImageManager.createImage).not.toHaveBeenCalled();
  });

  it("shows the map icon when the image cannot be created", async () => {
    jest
      .mocked(StaticMapImageManager.createImage)
      .mockRejectedValue(new Error("no style"));
    await renderWithProviders(
      <RouteMapPreview route={twoStops} width={256} height={128} />,
      {
        queryClient: createChatsQueryClient(),
      },
    );

    expect(
      await screen.findByText(ioniconGlyph("map-outline")),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText("Route map preview")).not.toBeOnTheScreen();
  });
});
