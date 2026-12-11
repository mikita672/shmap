import { screen } from "@testing-library/react-native";

import { PlaceSummary } from "@/components/chats/place-summary";
import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { makePlace } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { imageUris } from "./chats.helpers";

describe("PlaceSummary", () => {
  it("shows a map thumbnail, the name and the address", async () => {
    await renderWithProviders(<PlaceSummary place={makePlace()} />);

    expect(screen.getByText("Palace of Culture")).toBeOnTheScreen();
    expect(screen.getByText("plac Defilad 1, Warszawa")).toBeOnTheScreen();
    expect(screen.getByLabelText("Map preview")).toBeOnTheScreen();
    await screen.findByText(/OpenStreetMap/);
    expect(imageUris()).toEqual(["file:///static-map.png"]);
    expect(StaticMapImageManager.createImage).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [21.0067, 52.2319],
        width: 56,
        height: 56,
      }),
    );
  });

  it("leaves the address out when the place has none", async () => {
    await renderWithProviders(
      <PlaceSummary
        place={makePlace({ name: "Dropped Pin", address: null })}
      />,
    );

    expect(screen.getByText("Dropped Pin")).toBeOnTheScreen();
    expect(
      screen.queryByText("plac Defilad 1, Warszawa"),
    ).not.toBeOnTheScreen();
    await screen.findByText(/OpenStreetMap/);
  });
});
