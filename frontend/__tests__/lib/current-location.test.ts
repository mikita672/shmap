import { Platform } from "react-native";
import { LocationManager } from "@maplibre/maplibre-react-native";

import {
  getCurrentLocation,
  getFreshLocation,
  getUserPosition,
} from "@/lib/current-location";
import { enqueuePermissionRequest } from "@/lib/permission-queue";
import { mockPosition } from "@/test/mocks/maplibre";

type Reading = ReturnType<typeof mockPosition>;

const krakow = { latitude: 50.06, longitude: 19.94 };
let listeners: ((reading: Reading) => void)[];
let controller: AbortController;

function makeReading({ accuracy = 5, age = 0 } = {}): Reading {
  const position = mockPosition(krakow.longitude, krakow.latitude);
  return {
    coords: { ...position.coords, accuracy },
    timestamp: Date.now() - age,
  };
}

function mockLastReading(reading: Reading | undefined) {
  jest
    .mocked(LocationManager.getCurrentPosition)
    .mockResolvedValue(reading as Reading);
}

function sendReading(reading: Reading) {
  [...listeners].forEach((listener) => listener(reading));
}

function startReadings() {
  jest.useFakeTimers();
  listeners = [];
  controller = new AbortController();
  jest.mocked(LocationManager.addListener).mockImplementation((listener) => {
    listeners.push(listener as (reading: Reading) => void);
  });
  jest
    .mocked(LocationManager.removeListener)
    .mockImplementation((listener) => {
      listeners = listeners.filter((current) => current !== listener);
    });
}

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

describe("getFreshLocation", () => {
  beforeEach(startReadings);
  afterEach(() => jest.useRealTimers());

  it.each([
    ["new", {}],
    ["almost a minute old", { age: 59_000 }],
    ["accurate to 100 m", { accuracy: 100 }],
  ])("uses the last reading at once when it is %s", async (_name, options) => {
    mockLastReading(makeReading(options));

    await expect(getFreshLocation(controller.signal)).resolves.toEqual(krakow);
    expect(LocationManager.addListener).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", undefined],
    ["too old", { age: 61_000 }],
    ["not accurate enough", { accuracy: 101 }],
  ])("waits for a new reading when the last one is %s", async (_, options) => {
    mockLastReading(options && makeReading(options));
    const location = getFreshLocation(controller.signal);
    await jest.advanceTimersByTimeAsync(4_000);

    sendReading(makeReading());

    await expect(location).resolves.toEqual(krakow);
    expect(listeners).toHaveLength(0);
  });

  it("skips readings that are too old or not accurate enough while it waits", async () => {
    mockLastReading(undefined);
    const location = getFreshLocation(controller.signal);
    await jest.advanceTimersByTimeAsync(0);

    sendReading(makeReading({ age: 61_000 }));
    sendReading(makeReading({ accuracy: 101 }));
    expect(listeners).toHaveLength(1);
    sendReading(makeReading({ accuracy: 20 }));

    await expect(location).resolves.toEqual(krakow);
  });

  it("gives up after 5 seconds and stops listening", async () => {
    mockLastReading(undefined);
    const location = getFreshLocation(controller.signal);
    await jest.advanceTimersByTimeAsync(4_999);
    expect(listeners).toHaveLength(1);

    await jest.advanceTimersByTimeAsync(1);

    await expect(location).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
  });

  it("stops listening at once when it is cancelled", async () => {
    mockLastReading(undefined);
    const location = getFreshLocation(controller.signal);
    await jest.advanceTimersByTimeAsync(0);
    expect(listeners).toHaveLength(1);

    controller.abort();

    await expect(location).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("doesn't read the position when it is cancelled during the permission question", async () => {
    jest
      .mocked(LocationManager.requestPermissions)
      .mockImplementationOnce(async () => {
        controller.abort();
        return true;
      });

    await expect(getFreshLocation(controller.signal)).resolves.toBeNull();
    expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
  });

  it("doesn't ask for permission when it is cancelled behind another prompt", async () => {
    let releasePrompt!: () => void;
    const otherPrompt = enqueuePermissionRequest(
      () => new Promise<void>((resolve) => (releasePrompt = resolve)),
    );

    const location = getFreshLocation(controller.signal);
    await Promise.resolve();
    controller.abort();
    releasePrompt();
    await otherPrompt;

    await expect(location).resolves.toBeNull();
    expect(LocationManager.requestPermissions).not.toHaveBeenCalled();
  });

  it("returns null when permission is denied", async () => {
    jest
      .mocked(LocationManager.requestPermissions)
      .mockResolvedValueOnce(false);

    await expect(getFreshLocation(controller.signal)).resolves.toBeNull();
    expect(LocationManager.addListener).not.toHaveBeenCalled();
  });

  it("returns null when reading the position fails", async () => {
    jest
      .mocked(LocationManager.getCurrentPosition)
      .mockRejectedValueOnce(new Error("location services off"));

    await expect(getFreshLocation(controller.signal)).resolves.toBeNull();
  });

  it("reads iPhone timestamps in seconds", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const reading = makeReading({ age: 59_000 });
    mockLastReading({ ...reading, timestamp: reading.timestamp / 1000 });

    await expect(getFreshLocation(controller.signal)).resolves.toEqual(krakow);
  });
});

describe("getUserPosition", () => {
  beforeEach(startReadings);
  afterEach(() => jest.useRealTimers());

  it("uses the last known position at once, however old and rough it is", async () => {
    const reading = makeReading({ age: 3_600_000, accuracy: 900 });
    mockLastReading(reading);

    await expect(getUserPosition(controller.signal)).resolves.toEqual(reading);
    expect(LocationManager.addListener).not.toHaveBeenCalled();
    expect(LocationManager.requestPermissions).not.toHaveBeenCalled();
  });

  it("waits for the next reading when no position is known", async () => {
    const reading = makeReading({ accuracy: 900 });
    mockLastReading(undefined);
    const position = getUserPosition(controller.signal);
    await jest.advanceTimersByTimeAsync(4_000);

    sendReading(reading);

    await expect(position).resolves.toEqual(reading);
    expect(listeners).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("skips the empty readings an iPhone sends before its first position", async () => {
    mockLastReading(undefined);
    const position = getUserPosition(controller.signal);
    await jest.advanceTimersByTimeAsync(0);

    sendReading(undefined as unknown as Reading);
    expect(listeners).toHaveLength(1);
    const reading = makeReading();
    sendReading(reading);

    await expect(position).resolves.toEqual(reading);
  });

  it("finds nothing after 5 seconds and stops listening", async () => {
    mockLastReading(undefined);
    const position = getUserPosition(controller.signal);
    await jest.advanceTimersByTimeAsync(4_999);
    expect(listeners).toHaveLength(1);

    await jest.advanceTimersByTimeAsync(1);

    await expect(position).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
  });

  it("stops listening at once when it is cancelled", async () => {
    mockLastReading(undefined);
    const position = getUserPosition(controller.signal);
    await jest.advanceTimersByTimeAsync(0);
    expect(listeners).toHaveLength(1);

    controller.abort();

    await expect(position).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("doesn't start listening when it is cancelled while it reads the last position", async () => {
    mockLastReading(undefined);
    const position = getUserPosition(controller.signal);
    controller.abort();

    await expect(position).resolves.toBeNull();
    expect(LocationManager.addListener).not.toHaveBeenCalled();
  });

  it("finds nothing when reading the position fails", async () => {
    jest
      .mocked(LocationManager.getCurrentPosition)
      .mockRejectedValueOnce(new Error("location services off"));

    await expect(getUserPosition(controller.signal)).resolves.toBeNull();
  });

  it("only listens on iPhone, where asking makes the library forget the position", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const known = makeReading();
    jest.mocked(LocationManager.addListener).mockImplementation((listener) => {
      (listener as (reading: Reading) => void)(known);
    });

    await expect(getUserPosition(controller.signal)).resolves.toEqual(known);
    expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
    expect(LocationManager.removeListener).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});
