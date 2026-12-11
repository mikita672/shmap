import type { PlaceDetails } from "@/lib/api/geocoding";
import { parsePlaceParam, toChatPlace, toPlaceDetails } from "@/lib/chat-place";
import { makePlace } from "@/test/fixtures";

function details(overrides: Partial<PlaceDetails> = {}): PlaceDetails {
  return {
    id: "N123",
    name: "Palace of Culture",
    displayName: "Palace of Culture, plac Defilad, Warszawa, Polska",
    category: "Attraction",
    osmKey: "tourism",
    osmValue: "attraction",
    street: "plac Defilad",
    housenumber: "1",
    city: "Warszawa",
    latitude: 52.2319,
    longitude: 21.0067,
    ...overrides,
  };
}

describe("toChatPlace", () => {
  it("keeps the OSM id, name, tags and coordinates and builds a short address", () => {
    expect(toChatPlace(details())).toEqual({
      osmId: "N123",
      name: "Palace of Culture",
      address: "plac Defilad 1, Warszawa",
      osmKey: "tourism",
      osmValue: "attraction",
      latitude: 52.2319,
      longitude: 21.0067,
    });
  });

  it("drops the id of a dropped pin", () => {
    expect(
      toChatPlace(details({ id: "pin_52.231900_21.006700" })).osmId,
    ).toBeNull();
  });

  it("names a place without a name Dropped Pin", () => {
    expect(toChatPlace(details({ name: "   " })).name).toBe("Dropped Pin");
  });

  it("trims the text fields", () => {
    expect(
      toChatPlace(
        details({
          id: " N1 ",
          name: "  Wawel  ",
          osmKey: " tourism ",
          osmValue: " castle ",
        }),
      ),
    ).toMatchObject({
      osmId: "N1",
      name: "Wawel",
      osmKey: "tourism",
      osmValue: "castle",
    });
  });

  it("cuts the text fields to the API limits", () => {
    const place = toChatPlace(
      details({
        id: "N".repeat(40),
        name: "a".repeat(250),
        street: "s".repeat(400),
        housenumber: undefined,
        city: undefined,
        osmKey: "k".repeat(60),
        osmValue: "v".repeat(60),
      }),
    );

    expect(place.osmId).toHaveLength(32);
    expect(place.name).toHaveLength(200);
    expect(place.address).toHaveLength(300);
    expect(place.osmKey).toHaveLength(50);
    expect(place.osmValue).toHaveLength(50);
  });

  it.each([
    ["street and number only", { city: undefined }, "plac Defilad 1"],
    [
      "street only",
      { housenumber: undefined, city: undefined },
      "plac Defilad",
    ],
    ["number and city", { street: undefined }, "1, Warszawa"],
    ["city only", { street: undefined, housenumber: undefined }, "Warszawa"],
  ])("builds the address from the %s", (_, overrides, expected) => {
    expect(toChatPlace(details(overrides)).address).toBe(expected);
  });

  it("falls back to the display name without street and city", () => {
    expect(
      toChatPlace(
        details({ street: undefined, housenumber: undefined, city: undefined }),
      ).address,
    ).toBe("Palace of Culture, plac Defilad, Warszawa, Polska");
  });

  it("uses null for missing address and tags", () => {
    expect(
      toChatPlace(
        details({
          street: undefined,
          housenumber: undefined,
          city: undefined,
          displayName: "",
          osmKey: undefined,
          osmValue: "  ",
        }),
      ),
    ).toMatchObject({ address: null, osmKey: null, osmValue: null });
  });
});

describe("parsePlaceParam", () => {
  const valid = {
    osmId: "N123",
    name: "Palace of Culture",
    address: "plac Defilad 1, Warszawa",
    osmKey: "tourism",
    osmValue: "attraction",
    latitude: 52.2319,
    longitude: 21.0067,
  };

  it("parses a place sent as a route param", () => {
    expect(parsePlaceParam(JSON.stringify(valid))).toEqual(valid);
  });

  it("fills missing optional fields with null and drops unknown fields", () => {
    expect(
      parsePlaceParam(
        JSON.stringify({ name: "Pin", latitude: 0, longitude: 0, extra: true }),
      ),
    ).toEqual({
      osmId: null,
      name: "Pin",
      address: null,
      osmKey: null,
      osmValue: null,
      latitude: 0,
      longitude: 0,
    });
  });

  it("accepts null optional fields and the coordinate limits", () => {
    expect(
      parsePlaceParam(
        JSON.stringify({
          ...valid,
          osmId: null,
          address: null,
          latitude: -90,
          longitude: 180,
        }),
      ),
    ).toMatchObject({
      osmId: null,
      address: null,
      latitude: -90,
      longitude: 180,
    });
  });

  it.each([
    ["no param", undefined],
    ["an array param", ["a", "b"]],
    ["invalid JSON", "{name"],
    ["JSON null", "null"],
    ["a JSON string", '"Wawel"'],
    ["a JSON number", "42"],
  ])("returns null for %s", (_, param) => {
    expect(parsePlaceParam(param)).toBeNull();
  });

  it.each([
    ["a missing name", { name: undefined }],
    ["a blank name", { name: "  " }],
    ["a numeric name", { name: 5 }],
    ["a latitude above 90", { latitude: 90.0001 }],
    ["a longitude below -180", { longitude: -180.5 }],
    ["a string latitude", { latitude: "52.2" }],
    ["a missing longitude", { longitude: undefined }],
    ["a numeric osmId", { osmId: 123 }],
    ["an object address", { address: { city: "Warszawa" } }],
    ["a boolean osmKey", { osmKey: true }],
    ["a numeric osmValue", { osmValue: 1 }],
  ])("returns null for %s", (_, overrides) => {
    expect(
      parsePlaceParam(JSON.stringify({ ...valid, ...overrides })),
    ).toBeNull();
  });
});

describe("toPlaceDetails", () => {
  it("turns a chat place into place details for the place sheet", () => {
    expect(toPlaceDetails(makePlace())).toEqual({
      id: "N123",
      name: "Palace of Culture",
      displayName: "plac Defilad 1, Warszawa",
      category: "Attraction",
      osmKey: "tourism",
      osmValue: "attraction",
      latitude: 52.2319,
      longitude: 21.0067,
    });
  });

  it("builds a pin id from the coordinates when the place has no OSM id", () => {
    const place = makePlace({
      osmId: null,
      latitude: 52.2,
      longitude: -0.12345678,
    });
    expect(toPlaceDetails(place).id).toBe("pin_52.200000_-0.123457");
  });

  it("uses an empty display name and the generic category without address and tags", () => {
    expect(
      toPlaceDetails(
        makePlace({ address: null, osmKey: null, osmValue: null }),
      ),
    ).toMatchObject({
      displayName: "",
      category: "Place",
      osmKey: undefined,
      osmValue: undefined,
    });
  });

  it("round-trips a dropped pin back to a place without an OSM id", () => {
    const pin = makePlace({
      osmId: null,
      name: "Dropped Pin",
      osmKey: null,
      osmValue: null,
    });
    expect(toChatPlace(toPlaceDetails(pin))).toEqual(pin);
  });
});
