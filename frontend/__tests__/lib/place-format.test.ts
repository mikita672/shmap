import type { PlaceDetails } from "@/lib/api/geocoding";
import {
  getPlaceCopyText,
  getPlaceLines,
  getPlaceShareText,
} from "@/lib/place-format";

function details(overrides: Partial<PlaceDetails> = {}): PlaceDetails {
  return {
    id: "N123",
    name: "Palace of Culture",
    displayName: "Palace of Culture, Warszawa",
    category: "Attraction",
    street: "plac Defilad",
    housenumber: "1",
    locality: "Śródmieście Północne",
    district: "Śródmieście",
    city: "Warszawa",
    postcode: "00-901",
    country: "Polska",
    latitude: 52.2319,
    longitude: 21.0067,
    ...overrides,
  };
}

const bare = {
  street: undefined,
  housenumber: undefined,
  locality: undefined,
  district: undefined,
  city: undefined,
  postcode: undefined,
  country: undefined,
};

describe("getPlaceLines", () => {
  it("builds the street, locality and city lines and the coordinates", () => {
    expect(getPlaceLines(details())).toEqual({
      streetLine: "plac Defilad 1",
      localityLine: "Śródmieście Północne, Śródmieście",
      cityLine: "Warszawa, 00-901, Polska",
      coordsText: "52.23190, 21.00670",
      fullAddress:
        "plac Defilad 1\nŚródmieście Północne, Śródmieście\nWarszawa, 00-901, Polska",
    });
  });

  it("skips missing parts and empty lines", () => {
    expect(
      getPlaceLines(
        details({
          ...bare,
          housenumber: "7",
          postcode: "31-001",
          country: "Polska",
        }),
      ),
    ).toMatchObject({
      streetLine: "7",
      localityLine: "",
      cityLine: "31-001, Polska",
      fullAddress: "7\n31-001, Polska",
    });
  });

  it("returns empty lines for a place without an address", () => {
    expect(getPlaceLines(details(bare))).toMatchObject({
      streetLine: "",
      localityLine: "",
      cityLine: "",
      fullAddress: "",
    });
  });

  it("rounds the coordinates to five decimals", () => {
    expect(
      getPlaceLines(details({ latitude: -33.868819, longitude: 151.2 }))
        .coordsText,
    ).toBe("-33.86882, 151.20000");
  });
});

describe("getPlaceCopyText", () => {
  it("joins the name, full address and coordinates", () => {
    expect(
      getPlaceCopyText(details({ locality: undefined, district: undefined })),
    ).toBe(
      "Palace of Culture\nplac Defilad 1\nWarszawa, 00-901, Polska\n52.23190, 21.00670",
    );
  });

  it("uses the display name when there is no address", () => {
    expect(getPlaceCopyText(details(bare))).toBe(
      "Palace of Culture\nPalace of Culture, Warszawa\n52.23190, 21.00670",
    );
  });

  it("skips an empty name and display name", () => {
    expect(
      getPlaceCopyText(details({ ...bare, name: "", displayName: "" })),
    ).toBe("52.23190, 21.00670");
  });
});

describe("getPlaceShareText", () => {
  it("adds labelled coordinates and an OpenStreetMap link", () => {
    expect(
      getPlaceShareText(details({ locality: undefined, district: undefined })),
    ).toBe(
      [
        "Palace of Culture",
        "plac Defilad 1\nWarszawa, 00-901, Polska",
        "Coordinates: 52.23190, 21.00670",
        "https://www.openstreetmap.org/?mlat=52.2319&mlon=21.0067&zoom=17",
      ].join("\n"),
    );
  });

  it("uses the display name when there is no address and skips an empty name", () => {
    expect(getPlaceShareText(details({ ...bare, name: "" }))).toBe(
      [
        "Palace of Culture, Warszawa",
        "Coordinates: 52.23190, 21.00670",
        "https://www.openstreetmap.org/?mlat=52.2319&mlon=21.0067&zoom=17",
      ].join("\n"),
    );
  });
});
