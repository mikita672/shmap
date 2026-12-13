import { LogManager } from "@maplibre/maplibre-react-native";

import "@/lib/maplibre-log-filter";

type LogHandler = (log: { message: string; tag: string }) => boolean;

let handler: LogHandler;

// The filter is registered at import time; record it before clearMocks runs.
beforeAll(() => {
  expect(LogManager.onLog).toHaveBeenCalledTimes(1);
  handler = jest.mocked(LogManager.onLog).mock
    .calls[0][0] as unknown as LogHandler;
});

describe("MapLibre log filter", () => {
  it("swallows the location component's 'last location' warning", () => {
    expect(
      handler({
        tag: "Mbgl-LocationComponent",
        message: "Failed to obtain last location update: permission missing",
      }),
    ).toBe(true);
  });

  it.each([
    { tag: "Mbgl-LocationComponent", message: "Location engine started" },
    {
      tag: "Mbgl-HttpRequest",
      message: "Failed to obtain last location update",
    },
    { tag: "Mbgl", message: "Style failed to load" },
  ])("lets other logs through ($tag: $message)", (log) => {
    expect(handler(log)).toBe(false);
  });
});
