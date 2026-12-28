import {
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
  getMapyDirectionsUrl,
  getOlderStopAppleMapsUrl,
  getStopAppleMapsUrl,
  getStopGeoUrl,
  getStopNavigationUrl,
} from "@/lib/map-link";
import { makePlace, makeRouteStop } from "@/test/fixtures";

function stop(latitude: number, longitude: number) {
  return makeRouteStop({ place: makePlace({ latitude, longitude }) });
}

function params(url: string) {
  const [base, query] = url.split("?");
  return { base, entries: query.split("&") };
}

describe("getGoogleMapsDirectionsUrl", () => {
  it("returns null for a route without stops", () => {
    expect(getGoogleMapsDirectionsUrl([], "WALKING")).toBeNull();
  });

  it("navigates to a single stop from the current location", () => {
    expect(
      getGoogleMapsDirectionsUrl([stop(52.2297, 21.0122)], "WALKING"),
    ).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=52.2297%2C21.0122&travelmode=walking&dir_action=navigate",
    );
  });

  it("uses the last stop as the destination and the others as waypoints in order", () => {
    const url = getGoogleMapsDirectionsUrl(
      [stop(52.1, 21.1), stop(52.2, 21.2), stop(52.3, 21.3)],
      "DRIVING",
    );

    expect(params(url!)).toEqual({
      base: "https://www.google.com/maps/dir/",
      entries: [
        "api=1",
        "destination=52.3%2C21.3",
        "travelmode=driving",
        "dir_action=navigate",
        "waypoints=52.1%2C21.1%7C52.2%2C21.2",
      ],
    });
  });

  it("decodes back to the coordinates of every stop", () => {
    const url = new URL(
      getGoogleMapsDirectionsUrl(
        [stop(-33.8688, 151.2093), stop(50.0647, 19.945)],
        "WALKING",
      )!,
    );

    expect(url.searchParams.get("destination")).toBe("50.0647,19.945");
    expect(url.searchParams.get("waypoints")).toBe("-33.8688,151.2093");
    expect(url.searchParams.get("travelmode")).toBe("walking");
  });

  it("does not change the stops it is given", () => {
    const stops = [stop(52.1, 21.1), stop(52.2, 21.2)];
    const copy = structuredClone(stops);

    getGoogleMapsDirectionsUrl(stops, "WALKING");

    expect(stops).toEqual(copy);
  });
});

describe("getAppleMapsDirectionsUrl", () => {
  it("returns null for a route without stops", () => {
    expect(getAppleMapsDirectionsUrl([], "DRIVING")).toBeNull();
  });

  it("leads to a single stop from the current location", () => {
    expect(getAppleMapsDirectionsUrl([stop(52.2297, 21.0122)], "WALKING")).toBe(
      "https://maps.apple.com/directions?destination=52.2297%2C21.0122&mode=walking",
    );
  });

  it("repeats the waypoint parameter for every stop before the last one, in order", () => {
    const url = getAppleMapsDirectionsUrl(
      [stop(52.1, 21.1), stop(52.2, 21.2), stop(52.3, 21.3)],
      "DRIVING",
    );

    expect(params(url!)).toEqual({
      base: "https://maps.apple.com/directions",
      entries: [
        "destination=52.3%2C21.3",
        "waypoint=52.1%2C21.1",
        "waypoint=52.2%2C21.2",
        "mode=driving",
      ],
    });
  });
});

describe("getMapyDirectionsUrl", () => {
  const location = { latitude: 52.2, longitude: 21 };
  const threeStops = [stop(52.1, 21.1), stop(52.2, 21.2), stop(52.3, 21.3)];

  it.each([null, location])(
    "returns null for a route without stops when the location is %j",
    (place) => {
      expect(getMapyDirectionsUrl([], "WALKING", place)).toBeNull();
    },
  );

  it("navigates from the location through every stop in order, longitude first", () => {
    const url = getMapyDirectionsUrl(threeStops, "WALKING", location);

    expect(params(url!)).toEqual({
      base: "https://mapy.com/fnc/v1/route",
      entries: [
        "start=21%2C52.2",
        "end=21.3%2C52.3",
        "waypoints=21.1%2C52.1%3B21.2%2C52.2",
        "routeType=foot_fast",
        "navigate=true",
      ],
    });
  });

  it("navigates from the location to a single stop", () => {
    expect(getMapyDirectionsUrl([threeStops[0]], "DRIVING", location)).toBe(
      "https://mapy.com/fnc/v1/route?start=21%2C52.2&end=21.1%2C52.1&routeType=car_fast&navigate=true",
    );
  });

  it("plans from the first stop without starting navigation when there is no location", () => {
    const url = getMapyDirectionsUrl(threeStops, "DRIVING", null);

    expect(params(url!).entries).toEqual([
      "start=21.1%2C52.1",
      "end=21.3%2C52.3",
      "waypoints=21.2%2C52.2",
      "routeType=car_fast",
    ]);
  });

  it("leaves out waypoints between two stops when there is no location", () => {
    const url = getMapyDirectionsUrl(threeStops.slice(0, 2), "WALKING", null);

    expect(params(url!).entries).toEqual([
      "start=21.1%2C52.1",
      "end=21.2%2C52.2",
      "routeType=foot_fast",
    ]);
  });

  it("lets Mapy find the location for a single stop when we don't have it", () => {
    expect(getMapyDirectionsUrl([threeStops[0]], "WALKING", null)).toBe(
      "https://mapy.com/fnc/v1/route?end=21.1%2C52.1&routeType=foot_fast&navigate=true",
    );
  });

  it("does not change the stops it is given", () => {
    const copy = structuredClone(threeStops);

    getMapyDirectionsUrl(threeStops, "WALKING", null);

    expect(threeStops).toEqual(copy);
  });
});

describe("getStopGeoUrl", () => {
  function geoUrl(name: string) {
    return getStopGeoUrl(
      makePlace({ name, latitude: 52.2319, longitude: 21.0067 }),
    );
  }

  it("points at the place and labels it with its name", () => {
    expect(geoUrl("Zachęta")).toBe("geo:0,0?q=52.2319,21.0067(Zach%C4%99ta)");
  });

  it("encodes spaces and Polish letters in the name", () => {
    expect(geoUrl("Plac Żelaznej Bramy")).toBe(
      "geo:0,0?q=52.2319,21.0067(Plac%20%C5%BBelaznej%20Bramy)",
    );
  });

  it("replaces every & with +, because Mapy searches for the text otherwise", () => {
    expect(geoUrl("Bar & Grill & Co")).toBe(
      "geo:0,0?q=52.2319,21.0067(Bar%20%2B%20Grill%20%2B%20Co)",
    );
  });

  it("encodes brackets in the name, so only the label's own brackets stay", () => {
    expect(geoUrl("Hala (stara) (B)")).toBe(
      "geo:0,0?q=52.2319,21.0067(Hala%20%28stara%29%20%28B%29)",
    );
  });

  it("keeps negative coordinates", () => {
    expect(
      getStopGeoUrl(
        makePlace({
          name: "Opera",
          latitude: -33.8568,
          longitude: -151.2153,
        }),
      ),
    ).toBe("geo:0,0?q=-33.8568,-151.2153(Opera)");
  });
});

describe("getStopNavigationUrl", () => {
  it("leads to the place's coordinates", () => {
    expect(
      getStopNavigationUrl(
        makePlace({ latitude: 52.2319, longitude: 21.0067 }),
      ),
    ).toBe("geo-navigation:///directions?destination=52.2319%2C21.0067");
  });
});

describe("getStopAppleMapsUrl", () => {
  const place = makePlace({ latitude: 52.2319, longitude: 21.0067 });

  it.each([
    ["WALKING", "walking"],
    ["DRIVING", "driving"],
  ] as const)("leads to the place when the route is %s", (mode, value) => {
    expect(getStopAppleMapsUrl(place, mode)).toBe(
      `https://maps.apple.com/directions?destination=52.2319%2C21.0067&mode=${value}`,
    );
  });

  it.each([
    ["WALKING", "w"],
    ["DRIVING", "d"],
  ] as const)("has an older form when the route is %s", (mode, flag) => {
    expect(getOlderStopAppleMapsUrl(place, mode)).toBe(
      `https://maps.apple.com/?daddr=52.2319%2C21.0067&dirflg=${flag}`,
    );
  });
});
