import { Linking } from "react-native";
import { toast } from "sonner-native";

import { openRouteInMaps } from "@/lib/open-route-in-maps";
import { makePlace, makeRoute, makeRouteStop } from "@/test/fixtures";

// The local AppChooser native module exists only in the Android build (null elsewhere).
let mockAppChooser: { openWithChooser: jest.Mock } | null = null;
jest.mock("@/modules/app-chooser/src/AppChooserModule", () => ({
  __esModule: true,
  get default() {
    return mockAppChooser;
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
const directionsUrl =
  "https://www.google.com/maps/dir/?api=1&destination=52.2%2C21.2&travelmode=walking" +
  "&dir_action=navigate&waypoints=52.1%2C21.1";

let openURL: jest.SpyInstance;

beforeEach(() => {
  mockAppChooser = null;
  openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
});

describe("openRouteInMaps", () => {
  it("opens the Google Maps directions through the app chooser when it exists", async () => {
    mockAppChooser = {
      openWithChooser: jest.fn().mockResolvedValue(undefined),
    };

    await openRouteInMaps(route);

    expect(mockAppChooser.openWithChooser).toHaveBeenCalledWith(
      directionsUrl,
      "Open route with",
    );
    expect(openURL).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("opens the directions link directly without the app chooser", async () => {
    await openRouteInMaps(route);

    expect(openURL).toHaveBeenCalledWith(directionsUrl);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("does nothing for a route without stops", async () => {
    mockAppChooser = { openWithChooser: jest.fn() };

    await openRouteInMaps(makeRoute({ stops: [] }));

    expect(mockAppChooser.openWithChooser).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows an error toast when the app chooser fails", async () => {
    mockAppChooser = {
      openWithChooser: jest.fn().mockRejectedValue(new Error("no activity")),
    };

    await expect(openRouteInMaps(route)).resolves.toBeUndefined();

    expect(toast.error).toHaveBeenCalledWith("Couldn't open map apps");
  });

  it("shows an error toast when no app can open the link", async () => {
    openURL.mockRejectedValueOnce(new Error("No app can handle this URL"));

    await expect(openRouteInMaps(route)).resolves.toBeUndefined();

    expect(toast.error).toHaveBeenCalledWith("Couldn't open map apps");
  });
});
