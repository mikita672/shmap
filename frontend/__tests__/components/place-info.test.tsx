import { Text } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import {
  iconForCategory,
  PlaceAddress,
  PlaceCategoryIcon,
  PlaceHeader,
} from "@/components/place-info";
import * as Clipboard from "expo-clipboard";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { Ionicons } from "@/lib/icons";
import { renderWithProviders } from "@/test/utils";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

const glyph = (name: keyof typeof Ionicons.glyphMap) =>
  String.fromCodePoint(Ionicons.glyphMap[name] as number);

function makeDetails(overrides: Partial<PlaceDetails> = {}): PlaceDetails {
  return {
    id: "N1",
    name: "Cafe Nowy Swiat",
    displayName: "Nowy Swiat 1, Warszawa",
    category: "Café",
    osmKey: "amenity",
    osmValue: "cafe",
    latitude: 52.2319,
    longitude: 21.0067,
    ...overrides,
  };
}

describe("iconForCategory", () => {
  it.each([
    ["amenity", "cafe", "cafe-outline"],
    ["amenity", "restaurant", "restaurant-outline"],
    ["amenity", "pharmacy", "medkit-outline"],
    ["amenity", "marketplace", "storefront-outline"],
    ["amenity", "toilets", "business-outline"],
    ["amenity", undefined, "business-outline"],
    ["shop", "bakery", "storefront-outline"],
    ["tourism", "museum", "library-outline"],
    ["tourism", "hotel", "bed-outline"],
    ["tourism", "hostel", "bed-outline"],
    ["tourism", "motel", "bed-outline"],
    ["tourism", "viewpoint", "eye-outline"],
    ["tourism", "attraction", "compass-outline"],
    ["leisure", "park", "leaf-outline"],
    ["leisure", "garden", "leaf-outline"],
    ["leisure", "stadium", "trophy-outline"],
    ["leisure", "sports_centre", "trophy-outline"],
    ["leisure", "swimming_pool", "water-outline"],
    ["leisure", "playground", "football-outline"],
    ["highway", "footway", "navigate-outline"],
    ["railway", "station", "train-outline"],
    ["aeroway", "aerodrome", "airplane-outline"],
    ["natural", "beach", "leaf-outline"],
    ["place", "city", "location-outline"],
    ["building", "office", "business-outline"],
    ["office", "company", "location-outline"],
    [undefined, undefined, "location-outline"],
  ])("maps %s=%s to %s", (osmKey, osmValue, icon) => {
    expect(iconForCategory(osmKey, osmValue)).toBe(icon);
  });
});

describe("PlaceCategoryIcon", () => {
  it("shows the icon for the place category", async () => {
    await renderWithProviders(<PlaceCategoryIcon place={makeDetails()} />);

    expect(screen.getByText(glyph("cafe-outline"))).toBeOnTheScreen();
  });
});

describe("PlaceHeader", () => {
  it("shows the name, category badge and leading element, and closes", async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <PlaceHeader
        place={makeDetails()}
        leading={<Text>Lead</Text>}
        onClose={onClose}
      />,
    );

    expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    expect(screen.getByText("Café")).toBeOnTheScreen();
    expect(screen.getByText("Lead")).toBeOnTheScreen();
    expect(screen.getByText(glyph("cafe-outline"))).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("PlaceAddress", () => {
  it("shows the street, locality and city lines", async () => {
    await renderWithProviders(
      <PlaceAddress
        place={makeDetails({
          street: "Nowy Świat",
          housenumber: "1",
          locality: "Śródmieście Północne",
          district: "Śródmieście",
          city: "Warszawa",
          postcode: "00-001",
          country: "Poland",
        })}
      />,
    );

    expect(screen.getByText("Nowy Świat 1")).toBeOnTheScreen();
    expect(
      screen.getByText("Śródmieście Północne, Śródmieście"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Warszawa, 00-001, Poland")).toBeOnTheScreen();
    expect(screen.queryByText("Nowy Swiat 1, Warszawa")).toBeNull();
    expect(screen.getByText("52.23190, 21.00670")).toBeOnTheScreen();
  });

  it("falls back to the display name when there are no address parts", async () => {
    await renderWithProviders(<PlaceAddress place={makeDetails()} />);

    expect(screen.getByText("Nowy Swiat 1, Warszawa")).toBeOnTheScreen();
    expect(screen.getByText("52.23190, 21.00670")).toBeOnTheScreen();
  });

  it("does not repeat the coordinates when the display name is the coordinates", async () => {
    await renderWithProviders(
      <PlaceAddress
        place={makeDetails({ displayName: "52.23190, 21.00670" })}
      />,
    );

    expect(screen.getAllByText("52.23190, 21.00670")).toHaveLength(1);
  });

  it("copies the coordinates when tapped", async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    await renderWithProviders(<PlaceAddress place={makeDetails()} />);

    await fireEvent.press(screen.getByLabelText("Copy coordinates"));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Copied to clipboard"),
    );
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("52.23190, 21.00670");
  });
});
