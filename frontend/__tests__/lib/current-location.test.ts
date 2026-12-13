import { LocationManager } from "@maplibre/maplibre-react-native";

import { getCurrentLocation } from "@/lib/current-location";
import { enqueuePermissionRequest } from "@/lib/permission-queue";
import { mockPosition } from "@/test/mocks/maplibre";

describe("getCurrentLocation", () => {
  it("returns the current coordinates once location permission is granted", async () => {
    jest
      .mocked(LocationManager.getCurrentPosition)
      .mockResolvedValueOnce(mockPosition(19.94, 50.06));

    await expect(getCurrentLocation()).resolves.toEqual({
      latitude: 50.06,
      longitude: 19.94,
    });
    expect(LocationManager.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it("returns null without reading the position when permission is denied", async () => {
    jest
      .mocked(LocationManager.requestPermissions)
      .mockResolvedValueOnce(false);

    await expect(getCurrentLocation()).resolves.toBeNull();
    expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
  });

  it("returns null when no position is available", async () => {
    jest
      .mocked(LocationManager.getCurrentPosition)
      .mockResolvedValueOnce(
        undefined as unknown as ReturnType<typeof mockPosition>,
      );

    await expect(getCurrentLocation()).resolves.toBeNull();
  });

  it("returns null when the permission request fails", async () => {
    jest
      .mocked(LocationManager.requestPermissions)
      .mockRejectedValueOnce(new Error("no activity"));

    await expect(getCurrentLocation()).resolves.toBeNull();
  });

  it("returns null when reading the position fails", async () => {
    jest
      .mocked(LocationManager.getCurrentPosition)
      .mockRejectedValueOnce(new Error("location services off"));

    await expect(getCurrentLocation()).resolves.toBeNull();
  });

  it("waits for another permission prompt before asking for location", async () => {
    let releasePrompt!: () => void;
    const otherPrompt = enqueuePermissionRequest(
      () => new Promise<void>((resolve) => (releasePrompt = resolve)),
    );

    const location = getCurrentLocation();
    await Promise.resolve();
    await Promise.resolve();
    expect(LocationManager.requestPermissions).not.toHaveBeenCalled();

    releasePrompt();
    await otherPrompt;

    await expect(location).resolves.toEqual({
      latitude: 52.2297,
      longitude: 21.0122,
    });
    expect(LocationManager.requestPermissions).toHaveBeenCalledTimes(1);
  });
});
