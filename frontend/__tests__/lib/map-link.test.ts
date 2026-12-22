import {
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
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
