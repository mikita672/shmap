import { screen, waitFor } from "@testing-library/react-native";
import { StaticMapImageManager } from "@maplibre/maplibre-react-native";

import { MapPreview } from "@/components/map-preview";
import { Ionicons, MaterialIcons } from "@/lib/icons";
import { MAP_DATA_CREDIT } from "@/lib/map-credits";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

const pinGlyph = String.fromCodePoint(
  MaterialIcons.glyphMap["location-on"] as number,
);
const mapGlyph = String.fromCodePoint(
  Ionicons.glyphMap["map-outline"] as number,
);
const images = () =>
  screen.container.queryAll(
    (node) => node.type === "ViewManagerAdapter_ExpoImage",
  );

describe("MapPreview", () => {
  // useStaticMap keeps unused images for 30 minutes. That garbage-collection timer starts
  // when the test unmounts and would keep Jest running, so the timers are fake.
  let queryClient: ReturnType<typeof createTestQueryClient>;

  beforeEach(() => {
    jest.useFakeTimers();
    queryClient = createTestQueryClient();
  });

  it("shows the static map image with a centered pin and the map credit", async () => {
    await renderWithProviders(
      <MapPreview
        latitude={52.23}
        longitude={21.01}
        width={200}
        height={120}
      />,
      { queryClient },
    );

    expect(await screen.findByText(MAP_DATA_CREDIT)).toBeOnTheScreen();
    expect(StaticMapImageManager.createImage).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [21.01, 52.23],
        zoom: 15,
        width: 200,
        height: 120,
      }),
    );
    const preview = screen.getByLabelText("Map preview");
    expect(preview).toHaveStyle({ width: 200, height: 120 });
    // Default 36 px pin, its tip on the center: 60 - 36 * 22/24, 100 - 18.
    expect(screen.getByText(pinGlyph)).toHaveStyle({
      top: 27,
      left: 82,
      fontSize: 36,
    });
  });

  it("sizes the pin from pinSize", async () => {
    await renderWithProviders(
      <MapPreview
        latitude={52.23}
        longitude={21.01}
        width={200}
        height={120}
        pinSize={24}
        className="rounded-xl"
      />,
      { queryClient },
    );

    expect(await screen.findByText(pinGlyph)).toHaveStyle({
      top: 38,
      left: 88,
      fontSize: 24,
    });
  });

  it("shows nothing inside the frame while the image is being made", async () => {
    jest
      .mocked(StaticMapImageManager.createImage)
      .mockReturnValue(new Promise(() => {}));
    await renderWithProviders(
      <MapPreview
        latitude={52.23}
        longitude={21.01}
        width={200}
        height={120}
      />,
      { queryClient },
    );

    expect(screen.getByLabelText("Map preview").children).toHaveLength(0);
    expect(images()).toHaveLength(0);
  });

  it("shows a map icon when the image cannot be made", async () => {
    jest
      .mocked(StaticMapImageManager.createImage)
      .mockRejectedValue(new Error("no style"));
    // The hook retries once; skip the retry delay.
    queryClient.setDefaultOptions({ queries: { retryDelay: 0 } });
    await renderWithProviders(
      <MapPreview
        latitude={52.23}
        longitude={21.01}
        width={200}
        height={120}
        pinSize={30}
      />,
      { queryClient },
    );

    expect(await screen.findByText(mapGlyph)).toHaveStyle({ fontSize: 30 });
    expect(screen.queryByText(MAP_DATA_CREDIT)).toBeNull();
    await waitFor(() =>
      expect(StaticMapImageManager.createImage).toHaveBeenCalledTimes(2),
    );
  });
});
