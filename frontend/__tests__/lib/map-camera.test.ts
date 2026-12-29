import type {
  CameraRef,
  MapRef,
  ViewState,
} from "@maplibre/maplibre-react-native";

import {
  flyToUser,
  getBounds,
  getFlyDuration,
  getVisibleCenter,
  waitForAnimation,
} from "@/lib/map-camera";
import {
  cameraRefMethods,
  mapRefMethods,
  mockPosition,
} from "@/test/mocks/maplibre";

// Zoom 10, centered on [0, 0], one degree to each edge of the screen.
const VIEW: ViewState = {
  center: [0, 0],
  zoom: 10,
  bearing: 0,
  pitch: 0,
  bounds: [-1, -1, 1, 1],
};

describe("getFlyDuration", () => {
  it.each([
    ["a target at the center and the same zoom", VIEW, [0, 0], 10, 800],
    // 4 zoom levels × 250 ms.
    ["a target at the center 4 levels closer", VIEW, [0, 0], 14, 1000],
    // 3 half-screens away: 2 × log2(1 + 3) = 4 levels.
    ["a target three half-screens east", VIEW, [3, 0], 10, 1000],
    // Latitude: 7 half-screens away: 2 × log2(8) = 6 levels.
    ["a target seven half-screens north", VIEW, [0, -7], 10, 1500],
    // Zooming out: distance measured at zoom 8, where a half-screen is 4°.
    // 12° = 3 half-screens → 4 levels, plus 2 zoom levels.
    ["a target 12° east while zooming out to 8", { ...VIEW }, [12, 0], 8, 1500],
    ["a target on the other side of the world", VIEW, [170, 0], 10, 2500],
  ] as const)("flies to %s in %i ms", (_, view, target, zoom, expected) => {
    expect(getFlyDuration(view, [...target], zoom)).toBeCloseTo(expected, 6);
  });

  it("never flies faster than 800 ms", () => {
    expect(getFlyDuration(VIEW, [0.5, 0], 10)).toBe(800);
  });

  it("never flies longer than 2.5 s", () => {
    expect(getFlyDuration(VIEW, [0, 0], 22)).toBe(2500);
  });

  it("measures the distance at the current zoom when zooming in", () => {
    // Zooming in from 10 to 12 does not shrink the screen used for the distance.
    expect(getFlyDuration(VIEW, [3, 0], 12)).toBeCloseTo((2 + 4) * 250, 6);
  });
});

describe("waitForAnimation", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("resolves after the animation duration", async () => {
    const done = jest.fn();
    void waitForAnimation(1_000, new AbortController().signal).then(done);

    await jest.advanceTimersByTimeAsync(999);
    expect(done).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("resolves early and clears its timer when aborted", async () => {
    const controller = new AbortController();
    const done = jest.fn();
    void waitForAnimation(1_000, controller.signal).then(done);

    controller.abort();
    await jest.advanceTimersByTimeAsync(0);

    expect(done).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("flyToUser", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("flies with the padding and resolves once the flight is over", async () => {
    mapRefMethods.getViewState.mockResolvedValue({ ...VIEW, zoom: 15 });
    const padding = { top: 88, bottom: 400 };
    const done = jest.fn();
    void flyToUser({
      mapRef: { current: mapRefMethods as unknown as MapRef },
      cameraRef: { current: cameraRefMethods as unknown as CameraRef },
      position: mockPosition(0.5, 0),
      padding,
      signal: new AbortController().signal,
    }).then(done);

    await jest.advanceTimersByTimeAsync(800);
    expect(cameraRefMethods.flyTo).toHaveBeenCalledWith({
      center: [0.5, 0],
      zoom: 15,
      padding,
      duration: 800,
    });
    expect(done).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(150);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe("getVisibleCenter", () => {
  it("returns the middle of the screen without padding", () => {
    expect(getVisibleCenter({}, 400, 800)).toEqual([200, 400]);
  });

  it("returns the middle of what the padding leaves free", () => {
    expect(
      getVisibleCenter({ top: 100, right: 40, bottom: 300, left: 20 }, 400, 800),
    ).toEqual([190, 300]);
  });

  it("rounds the screen up to whole units, like the map on Android", () => {
    expect(getVisibleCenter({}, 392.7, 829.1)).toEqual([196.5, 415]);
  });
});

describe("getBounds", () => {
  it("returns null without points", () => {
    expect(getBounds([])).toBeNull();
  });

  it("returns a zero-size box for one point", () => {
    expect(getBounds([[21.0122, 52.2297]])).toEqual([
      21.0122, 52.2297, 21.0122, 52.2297,
    ]);
  });

  it("returns [west, south, east, north] around all points", () => {
    expect(
      getBounds([
        [21.0122, 52.2297],
        [19.945, 50.0647],
        [-0.1276, 51.5072],
      ]),
    ).toEqual([-0.1276, 50.0647, 21.0122, 52.2297]);
  });
});
