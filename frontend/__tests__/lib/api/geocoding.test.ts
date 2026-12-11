import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

import type * as GeocodingModule from "@/lib/api/geocoding";
import { secureStoreValues } from "@/test/mocks/expo-secure-store";

type Server = jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;

/**
 * photonClient is not exported and copies `axios.defaults.adapter` when it is created, so
 * the module is required after pointing the default adapter at this fake Photon server.
 */
const photon: Server = jest.fn();
let geocoding: typeof GeocodingModule;

beforeAll(() => {
  const previous = axios.defaults.adapter;
  axios.defaults.adapter = (config) => photon(config);
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after the fake adapter is set
  geocoding = require("@/lib/api/geocoding");
  axios.defaults.adapter = previous;
});

function reply(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
): AxiosResponse {
  const response: AxiosResponse = {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
  if (status >= 400) {
    throw new AxiosError(
      `Request failed with status code ${status}`,
      "ERR",
      config,
      null,
      response,
    );
  }
  return response;
}

function feature(
  properties: Partial<GeocodingModule.PhotonProperties> = {},
  coordinates: [number, number] = [21.0122, 52.2297],
): GeocodingModule.PhotonFeature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates },
    properties: {
      osm_id: 123,
      osm_type: "N",
      osm_key: "amenity",
      osm_value: "cafe",
      ...properties,
    },
  };
}

function lastPhotonRequest() {
  const [config] = photon.mock.calls[photon.mock.calls.length - 1];
  return config;
}

beforeEach(() => {
  photon.mockImplementation(async (config) =>
    reply(config, { type: "FeatureCollection", features: [] }),
  );
});

describe("searchPlaces", () => {
  it.each(["", "   ", "a", " b "])(
    "returns no results without a request for the too-short query %j",
    async (query) => {
      await expect(geocoding.searchPlaces({ query })).resolves.toEqual([]);
      expect(photon).not.toHaveBeenCalled();
    },
  );

  it("asks Photon for 5 English results of the trimmed query by default", async () => {
    const features = [feature({ name: "Cafe A" })];
    photon.mockImplementationOnce(async (config) =>
      reply(config, { type: "FeatureCollection", features }),
    );

    await expect(
      geocoding.searchPlaces({ query: "  cafe  " }),
    ).resolves.toEqual(features);

    const config = lastPhotonRequest();
    expect(config.baseURL).toBe("https://photon.komoot.io");
    expect(config.url).toBe("/api");
    expect(config.method).toBe("get");
    expect(config.timeout).toBe(5000);
    expect(config.params).toEqual({ q: "cafe", limit: 5, lang: "en" });
  });

  it("never sends the app's access token to Photon", async () => {
    secureStoreValues.set("access_token", "secret-access");

    await geocoding.searchPlaces({ query: "cafe" });

    expect(lastPhotonRequest().headers.Authorization).toBeUndefined();
  });

  it("sends the location bias, zoom, scale, limit and language when given", async () => {
    await geocoding.searchPlaces({
      query: "cafe",
      lat: 52.2,
      lon: 21.01,
      zoom: 14,
      locationBiasScale: 0.4,
      limit: 10,
      lang: "de",
    });

    expect(lastPhotonRequest().params).toEqual({
      q: "cafe",
      limit: 10,
      lang: "de",
      lat: 52.2,
      lon: 21.01,
      zoom: 14,
      location_bias_scale: 0.4,
    });
  });

  it("sends zero values of the optional parameters", async () => {
    await geocoding.searchPlaces({
      query: "cafe",
      lat: 0,
      lon: 0,
      zoom: 0,
      locationBiasScale: 0,
    });

    expect(lastPhotonRequest().params).toEqual({
      q: "cafe",
      limit: 5,
      lang: "en",
      lat: 0,
      lon: 0,
      zoom: 0,
      location_bias_scale: 0,
    });
  });

  it.each([
    { lat: 52.2, lon: undefined },
    { lat: undefined, lon: 21.01 },
  ])(
    "sends no location bias when only one coordinate is given (%o)",
    async ({ lat, lon }) => {
      await geocoding.searchPlaces({ query: "cafe", lat, lon });

      expect(lastPhotonRequest().params).toEqual({
        q: "cafe",
        limit: 5,
        lang: "en",
      });
    },
  );

  it("rejects when Photon fails", async () => {
    photon.mockImplementationOnce(async (config) => reply(config, {}, 503));

    await expect(
      geocoding.searchPlaces({ query: "cafe" }),
    ).rejects.toMatchObject({
      response: { status: 503 },
    });
  });
});

describe("reverseGeocode", () => {
  it("asks Photon for one English result at the point", async () => {
    await geocoding.reverseGeocode({ lat: 52.2297, lon: 21.0122 });

    const config = lastPhotonRequest();
    expect(config.url).toBe("/reverse");
    expect(config.params).toEqual({
      lat: 52.2297,
      lon: 21.0122,
      lang: "en",
      limit: 1,
    });
  });

  it("sends the requested language", async () => {
    await geocoding.reverseGeocode({ lat: 1, lon: 2, lang: "pl" });

    expect(lastPhotonRequest().params).toEqual({
      lat: 1,
      lon: 2,
      lang: "pl",
      limit: 1,
    });
  });

  it("returns the details of the first feature at the requested point", async () => {
    photon.mockImplementationOnce(async (config) =>
      reply(config, {
        type: "FeatureCollection",
        features: [
          feature({ name: "Cafe A", city: "Warsaw" }, [21.5, 52.5]),
          feature({ name: "Cafe B" }),
        ],
      }),
    );

    const details = await geocoding.reverseGeocode({
      lat: 52.2297,
      lon: 21.0122,
    });

    expect(details).toMatchObject({
      id: "N123",
      name: "Cafe A",
      displayName: "Warsaw",
      category: "Café",
      // The pressed point, not the feature's geometry.
      latitude: 52.2297,
      longitude: 21.0122,
    });
  });

  it.each([
    {
      name: "an empty feature list",
      data: { type: "FeatureCollection", features: [] },
    },
    { name: "a reply without features", data: { type: "FeatureCollection" } },
  ])("returns null for $name", async ({ data }) => {
    photon.mockImplementationOnce(async (config) => reply(config, data));

    await expect(
      geocoding.reverseGeocode({ lat: 1, lon: 2 }),
    ).resolves.toBeNull();
  });

  it("rejects when Photon fails", async () => {
    photon.mockImplementationOnce(async (config) => reply(config, {}, 500));

    await expect(
      geocoding.reverseGeocode({ lat: 1, lon: 2 }),
    ).rejects.toMatchObject({
      response: { status: 500 },
    });
  });
});

describe("featureToPlaceDetails", () => {
  const at = { lat: 52.2297, lon: 21.0122 };

  it("copies the address fields, category and the given coordinates", () => {
    const details = geocoding.featureToPlaceDetails(
      feature({
        osm_key: "tourism",
        osm_value: "museum",
        type: "house",
        name: "National Museum",
        street: "Aleje Jerozolimskie",
        housenumber: "3",
        postcode: "00-495",
        locality: "Śródmieście Południowe",
        district: "Śródmieście",
        city: "Warsaw",
        state: "Masovian",
        country: "Poland",
      }),
      at,
    );

    expect(details).toEqual({
      id: "N123",
      name: "National Museum",
      displayName:
        "Aleje Jerozolimskie, Śródmieście Południowe, Warsaw, 00-495, Poland",
      category: "Museum",
      osmKey: "tourism",
      osmValue: "museum",
      type: "house",
      street: "Aleje Jerozolimskie",
      housenumber: "3",
      postcode: "00-495",
      locality: "Śródmieście Południowe",
      district: "Śródmieście",
      city: "Warsaw",
      state: "Masovian",
      country: "Poland",
      latitude: 52.2297,
      longitude: 21.0122,
    });
  });

  it.each([
    {
      case: "an unnamed address: street and number, without repeating the street",
      properties: {
        street: "Marszałkowska",
        housenumber: "10",
        city: "Warsaw",
      },
      name: "Marszałkowska 10",
      displayName: "Warsaw",
    },
    {
      case: "a street without a number",
      properties: { street: "Marszałkowska", city: "Warsaw" },
      name: "Marszałkowska",
      displayName: "Warsaw",
    },
    {
      case: "a house number without a street: the city",
      properties: { housenumber: "10", city: "Warsaw", country: "Poland" },
      name: "Warsaw",
      displayName: "Poland",
    },
    {
      case: "no name, street or city: the coordinates",
      properties: { country: "Poland" },
      name: "52.22970, 21.01220",
      displayName: "Poland",
    },
    {
      case: "only parts equal to the name: district, state and country instead",
      properties: {
        name: "Poland",
        district: "Mokotów",
        state: "Masovian",
        country: "Poland",
      },
      name: "Poland",
      displayName: "Mokotów, Masovian, Poland",
    },
    {
      case: "no address at all",
      properties: {},
      name: "52.22970, 21.01220",
      displayName: "Unknown location",
    },
  ])("names $case", ({ properties, name, displayName }) => {
    const details = geocoding.featureToPlaceDetails(
      feature({ osm_key: "place", osm_value: "unknown", ...properties }),
      at,
    );

    expect(details.name).toBe(name);
    expect(details.displayName).toBe(displayName);
  });

  it.each([
    { case: "an OSM id of 0", properties: { osm_id: 0 } },
    { case: "no OSM type", properties: { osm_type: "" } },
  ])("builds a pin id from the coordinates for $case", ({ properties }) => {
    const details = geocoding.featureToPlaceDetails(feature(properties), at);

    expect(details.id).toBe("pin_52.229700_21.012200");
  });
});

describe("toSearchPlace", () => {
  const base = {
    id: "N1",
    name: "Cafe A",
    displayName: "ignored",
    category: "Café",
    latitude: 52.1,
    longitude: 21.1,
  };

  it("builds the subtitle from street and number, district, city, state and country", () => {
    const details = {
      ...base,
      street: "Marszałkowska",
      housenumber: "10",
      district: "Śródmieście",
      city: "Warsaw",
      state: "Masovian",
      country: "Poland",
    };

    expect(geocoding.toSearchPlace(details)).toEqual({
      id: "N1",
      name: "Cafe A",
      displayName: "Marszałkowska 10, Śródmieście, Warsaw, Masovian, Poland",
      latitude: 52.1,
      longitude: 21.1,
      details,
    });
  });

  it("uses the street alone when there is no house number", () => {
    const place = geocoding.toSearchPlace({
      ...base,
      street: "Marszałkowska",
      city: "Warsaw",
    });

    expect(place.displayName).toBe("Marszałkowska, Warsaw");
  });

  it("ignores a house number without a street and parts equal to the name", () => {
    const place = geocoding.toSearchPlace({
      ...base,
      name: "Warsaw",
      housenumber: "10",
      city: "Warsaw",
      country: "Poland",
    });

    expect(place.displayName).toBe("Poland");
  });

  it("falls back to the name when there is no address", () => {
    expect(geocoding.toSearchPlace(base).displayName).toBe("Cafe A");
  });
});

describe("featureToPlace", () => {
  it("turns a search result into a place at the feature's coordinates", () => {
    const place = geocoding.featureToPlace(
      feature(
        {
          name: "Cafe A",
          street: "Nowy Świat",
          housenumber: "5",
          city: "Warsaw",
        },
        [21.02, 52.23],
      ),
    );

    expect(place).toMatchObject({
      id: "N123",
      name: "Cafe A",
      displayName: "Nowy Świat 5, Warsaw",
      latitude: 52.23,
      longitude: 21.02,
      details: expect.objectContaining({
        category: "Café",
        latitude: 52.23,
        longitude: 21.02,
      }),
    });
  });
});

describe("droppedPin", () => {
  it("describes a pin at the coordinates", () => {
    expect(geocoding.droppedPin(52.2297123, 21.0122456)).toEqual({
      id: "pin_52.229712_21.012246",
      name: "Dropped Pin",
      displayName: "52.22971, 21.01225",
      category: "Place",
      latitude: 52.2297123,
      longitude: 21.0122456,
    });
  });
});

describe("formatOsmCategory", () => {
  it.each([
    ["amenity", "cafe", "Café"],
    ["amenity", "fuel", "Petrol Station"],
    ["shop", "supermarket", "Supermarket"],
    ["shop", "alcohol", "Off-Licence"],
    ["tourism", "museum", "Museum"],
    ["leisure", "park", "Park"],
    ["highway", "primary", "Main Road"],
    ["railway", "station", "Train Station"],
    ["aeroway", "aerodrome", "Airport"],
    ["natural", "peak", "Mountain Peak"],
    ["place", "village", "Village"],
    ["building", "church", "Church"],
  ])("names %s=%s as %s", (key, value, expected) => {
    expect(geocoding.formatOsmCategory(key, value)).toBe(expected);
  });

  it.each([
    ["amenity", "Amenity"],
    ["shop", "Shop"],
    ["tourism", "Tourism"],
    ["leisure", "Leisure"],
    ["highway", "Road"],
    ["railway", "Railway"],
    ["aeroway", "Airport"],
    ["natural", "Natural Feature"],
    ["place", "Place"],
    ["building", "Building"],
  ])(
    "falls back to the %s group name for unknown or missing values",
    (key, expected) => {
      expect(geocoding.formatOsmCategory(key, "something_else")).toBe(expected);
      expect(geocoding.formatOsmCategory(key, undefined)).toBe(expected);
      expect(geocoding.formatOsmCategory(key, "")).toBe(expected);
    },
  );

  it.each([
    ["office", "Office"],
    ["sport", "Sports Venue"],
  ])("names every %s value %s", (key, expected) => {
    expect(geocoding.formatOsmCategory(key, "anything")).toBe(expected);
  });

  it.each([
    ["house", "Address"],
    ["street", "Street"],
    ["city", "City"],
    ["district", "District"],
    ["locality", "Area"],
    ["county", "County"],
    ["state", "State / Region"],
    ["country", "Country"],
  ])("uses the Photon type %s for other keys: %s", (type, expected) => {
    expect(
      geocoding.formatOsmCategory("boundary", "administrative", type),
    ).toBe(expected);
  });

  it.each([
    { key: "boundary", value: "administrative", type: "other" },
    { key: "boundary", value: "administrative", type: undefined },
    { key: undefined, value: undefined, type: undefined },
  ])("returns Place when nothing matches (%o)", ({ key, value, type }) => {
    expect(geocoding.formatOsmCategory(key, value, type)).toBe("Place");
  });

  it("prefers the OSM key over the Photon type", () => {
    expect(geocoding.formatOsmCategory("shop", "bakery", "house")).toBe(
      "Bakery",
    );
  });
});
