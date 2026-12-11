import { screen } from "@testing-library/react-native";

import { MapImageCredit } from "@/components/map/map-image-credit";
import { MAP_DATA_CREDIT } from "@/lib/map-credits";
import { renderWithProviders } from "@/test/utils";

describe("MapImageCredit", () => {
  it("shows the map data credit over a static map image", async () => {
    await renderWithProviders(<MapImageCredit />);

    expect(screen.getByText(MAP_DATA_CREDIT)).toBeOnTheScreen();
    expect(
      screen.getByText("© OpenStreetMap  © OpenMapTiles"),
    ).toBeOnTheScreen();
  });

  it("does not catch touches meant for the image below", async () => {
    await renderWithProviders(<MapImageCredit />);

    expect(screen.root).toHaveProp("pointerEvents", "none");
  });
});
