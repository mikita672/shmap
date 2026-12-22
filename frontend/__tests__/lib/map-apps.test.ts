import { Linking, Platform } from "react-native";
import { toast } from "sonner-native";

import {
  getMapSupport,
  getUnavailableReason,
  openRouteInMaps,
  openStopInMaps,
  type MapApp,
} from "@/lib/map-apps";
import type { TravelMode } from "@/lib/types/api";
import { makePlace, makeRoute, makeRouteStop } from "@/test/fixtures";

// The local native module exists only in the Android build (null elsewhere).
let mockMapApps: { canOpen: jest.Mock; open: jest.Mock } | null = null;
jest.mock("@/modules/map-apps/src/MapAppsModule", () => ({
  __esModule: true,
  get default() {
    return mockMapApps;
  },
}));

const route = makeRoute({
  travelMode: "WALKING",
  stops: [
    makeRouteStop({
      id: 1,
      place: makePlace({ latitude: 52.1, longitude: 21.1 }),
    }),
    makeRouteStop({
      id: 2,
      place: makePlace({ latitude: 52.2, longitude: 21.2 }),
    }),
  ],
});
const googleUrl =
  "https://www.google.com/maps/dir/?api=1&destination=52.2%2C21.2&travelmode=walking" +
  "&dir_action=navigate&waypoints=52.1%2C21.1";

const appleUrl =
  "https://maps.apple.com/directions?destination=52.2%2C21.2&waypoint=52.1%2C21.1" +
  "&mode=walking";

function makeMapAppsModule({ canOpen = true } = {}) {
  return {
    canOpen: jest.fn().mockReturnValue(canOpen),
    open: jest.fn().mockResolvedValue(undefined),
  };
}

let openURL: jest.SpyInstance;

beforeEach(() => {
  mockMapApps = null;
  openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
});

describe("openRouteInMaps on Android", () => {
  it("opens the route in the Google Maps app itself", async () => {
    mockMapApps = makeMapAppsModule();

    await openRouteInMaps(route, "google");

    expect(mockMapApps.open).toHaveBeenCalledWith(
      googleUrl,
      "com.google.android.apps.maps",
    );
    expect(openURL).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("does nothing for a route without stops", async () => {
    mockMapApps = makeMapAppsModule();

    await openRouteInMaps(makeRoute({ stops: [] }), "google");

    expect(mockMapApps.open).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("names the app that couldn't be opened", async () => {
    mockMapApps = makeMapAppsModule();
    mockMapApps.open.mockRejectedValue(new Error("no activity"));

    await expect(openRouteInMaps(route, "google")).resolves.toBeUndefined();

    expect(toast.error).toHaveBeenCalledWith("Couldn't open Google Maps");
  });
});

describe("openRouteInMaps on iPhone", () => {
  it.each<[MapApp, string]>([
    ["google", googleUrl],
    ["apple", appleUrl],
  ])("opens the %s link", async (app, url) => {
    await openRouteInMaps(route, app);

    expect(openURL).toHaveBeenCalledWith(url);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each<[MapApp, string]>([
    ["google", "Couldn't open Google Maps"],
    ["apple", "Couldn't open Apple Maps"],
  ])("names the app when %s can't be opened", async (app, message) => {
    openURL.mockRejectedValueOnce(new Error("Unable to open URL"));

    await expect(openRouteInMaps(route, app)).resolves.toBeUndefined();

    expect(toast.error).toHaveBeenCalledWith(message);
  });
});

describe("openStopInMaps on Android", () => {
  const place = makePlace({
    name: "Bar & Grill",
    latitude: 52.1,
    longitude: 21.1,
  });

  it("lets the system offer every app that shows places", async () => {
    mockMapApps = makeMapAppsModule();

    await expect(openStopInMaps(place, "WALKING")).resolves.toBe(true);

    expect(openURL.mock.calls).toEqual([
      ["geo:0,0?q=52.1,21.1(Bar%20%2B%20Grill)"],
    ]);
    expect(mockMapApps.open).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells when no app could be opened", async () => {
    openURL.mockRejectedValue(new Error("no activity"));

    await expect(openStopInMaps(place, "WALKING")).resolves.toBe(false);

    expect(toast.error).toHaveBeenCalledWith("Couldn't open a map app");
  });
});

describe("openStopInMaps on iPhone", () => {
  const place = makePlace({ latitude: 52.1, longitude: 21.1 });
  const navigationUrl = "geo-navigation:///directions?destination=52.1%2C21.1";
  const appleMapsUrl =
    "https://maps.apple.com/directions?destination=52.1%2C21.1&mode=walking";

  function mockIphone(version: string, { hasNavigationApp = false } = {}) {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.spyOn(Platform, "Version", "get").mockReturnValue(version as never);
    jest
      .spyOn(Linking, "canOpenURL")
      .mockImplementation(
        async (url) => hasNavigationApp && url === "geo-navigation://",
      );
  }

  it("opens the default navigation app", async () => {
    mockIphone("26.0", { hasNavigationApp: true });

    await openStopInMaps(place, "WALKING");

    expect(openURL.mock.calls).toEqual([[navigationUrl]]);
  });

  it("falls back to Apple Maps when the navigation app doesn't open", async () => {
    mockIphone("26.0", { hasNavigationApp: true });
    openURL.mockRejectedValueOnce(new Error("Unable to open URL"));

    await expect(openStopInMaps(place, "WALKING")).resolves.toBe(true);

    expect(openURL.mock.calls).toEqual([[navigationUrl], [appleMapsUrl]]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["26.0", appleMapsUrl],
    ["18.4", appleMapsUrl],
    ["18.3.2", "https://maps.apple.com/?daddr=52.1%2C21.1&dirflg=w"],
  ])("opens Apple Maps with the link iOS %s knows", async (version, url) => {
    mockIphone(version);

    await openStopInMaps(place, "WALKING");

    expect(openURL.mock.calls).toEqual([[url]]);
  });

  it("tells when no app could be opened", async () => {
    mockIphone("26.0", { hasNavigationApp: true });
    openURL.mockRejectedValue(new Error("Unable to open URL"));

    await openStopInMaps(place, "WALKING");

    expect(openURL).toHaveBeenCalledTimes(2);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Couldn't open a map app");
  });
});

describe("getUnavailableReason", () => {
  it.each<[MapApp, TravelMode, number, string | null]>([
    ["google", "WALKING", 10, null],
    ["google", "DRIVING", 10, null],
    ["google", "WALKING", 11, "Up to 10 stops"],
    ["apple", "DRIVING", 10, null],
    ["apple", "DRIVING", 11, "Up to 10 stops"],
    ["apple", "WALKING", 1, null],
    ["apple", "WALKING", 2, "Unavailable in walking mode"],
    ["apple", "WALKING", 10, "Unavailable in walking mode"],
    ["apple", "WALKING", 11, "Up to 10 stops"],
  ])("%s, %s, %i stops: %s", (app, travelMode, stopCount, expected) => {
    const stops = Array.from({ length: stopCount }, (_, index) =>
      makeRouteStop({ id: index + 1 }),
    );

    expect(getUnavailableReason(app, makeRoute({ travelMode, stops }))).toBe(
      expected,
    );
  });
});

describe("getMapSupport on Android", () => {
  let canOpenURL: jest.SpyInstance;

  beforeEach(() => {
    canOpenURL = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
  });

  it("lists Google Maps when the app can open its links", async () => {
    mockMapApps = makeMapAppsModule();

    await expect(getMapSupport()).resolves.toMatchObject({
      routeApps: ["google"],
    });

    expect(mockMapApps.canOpen).toHaveBeenCalledWith(
      "https://www.google.com/maps/dir/",
      "com.google.android.apps.maps",
    );
  });

  it("lists nothing when Google Maps is missing", async () => {
    mockMapApps = makeMapAppsModule({ canOpen: false });

    await expect(getMapSupport()).resolves.toMatchObject({ routeApps: [] });
  });

  it("lists nothing without the native module", async () => {
    await expect(getMapSupport()).resolves.toMatchObject({ routeApps: [] });
  });

  it("can open a stop with another map app when Google Maps is missing", async () => {
    mockMapApps = makeMapAppsModule({ canOpen: false });

    await expect(getMapSupport()).resolves.toEqual({
      routeApps: [],
      canOpenStop: true,
    });

    expect(canOpenURL).toHaveBeenCalledWith("geo:0,0");
  });

  it("can't open a stop when no app handles geo links", async () => {
    canOpenURL.mockResolvedValue(false);

    await expect(getMapSupport()).resolves.toMatchObject({
      canOpenStop: false,
    });
  });

  it("treats a failed check as no app for a stop", async () => {
    canOpenURL.mockRejectedValue(new Error("Could not check"));

    await expect(getMapSupport()).resolves.toMatchObject({
      canOpenStop: false,
    });
  });
});

describe("getMapSupport on iPhone", () => {
  function mockIphone(version: string, installed: string[]) {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.spyOn(Platform, "Version", "get").mockReturnValue(version as never);
    return jest
      .spyOn(Linking, "canOpenURL")
      .mockImplementation(async (url) => installed.includes(url));
  }

  it.each(["18.4", "18.10", "26.0", "26"])(
    "lists both apps on iOS %s",
    async (version) => {
      mockIphone(version, ["comgooglemaps://", "maps://"]);

      await expect(getMapSupport()).resolves.toMatchObject({
        routeApps: ["google", "apple"],
      });
    },
  );

  it.each(["16.4", "18", "18.3.2"])(
    "leaves out Apple Maps on iOS %s, which can't open its route links",
    async (version) => {
      mockIphone(version, ["comgooglemaps://", "maps://"]);

      await expect(getMapSupport()).resolves.toMatchObject({
        routeApps: ["google"],
      });
    },
  );

  it("lists only the installed app", async () => {
    mockIphone("26.0", ["maps://"]);
    await expect(getMapSupport()).resolves.toMatchObject({
      routeApps: ["apple"],
    });
  });

  it("can still open a stop when both apps are missing", async () => {
    mockIphone("26.0", []);
    await expect(getMapSupport()).resolves.toEqual({
      routeApps: [],
      canOpenStop: true,
    });
  });

  it("treats a failed check as a missing app", async () => {
    mockIphone("26.0", []).mockImplementation(async (url) => {
      if (url === "comgooglemaps://") throw new Error("Unable to open URL");
      return true;
    });

    await expect(getMapSupport()).resolves.toMatchObject({
      routeApps: ["apple"],
    });
  });
});
