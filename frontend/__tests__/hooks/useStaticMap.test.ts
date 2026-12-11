import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { act, waitFor } from "@testing-library/react-native";

import { useStaticMap } from "@/hooks/useStaticMap";
import { MAP_STYLES } from "@/lib/map-style";
import { renderHookWithProviders } from "@/test/utils";

const OPTIONS = {
  latitude: 52.2319,
  longitude: 21.0067,
  width: 240,
  height: 120,
};

// Static images stay cached for 30 minutes; fake timers keep that gc timer from
// outliving the test.
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useStaticMap", () => {
  it.each([
    { isDark: false, scheme: "light" as const },
    { isDark: true, scheme: "dark" as const },
  ])(
    "renders a $scheme map image centred on the place",
    async ({ isDark, scheme }) => {
      const { result } = await renderHookWithProviders(
        () => useStaticMap(OPTIONS),
        { isDark },
      );

      await waitFor(() =>
        expect(result.current.data).toBe("file:///static-map.png"),
      );
      expect(StaticMapImageManager.createImage).toHaveBeenCalledWith({
        center: [21.0067, 52.2319],
        zoom: 15,
        mapStyle: MAP_STYLES[scheme],
        width: 240,
        height: 120,
        output: "file",
        attribution: false,
      });
    },
  );

  it("reuses the image for the same place and size", async () => {
    const first = await renderHookWithProviders(() => useStaticMap(OPTIONS));
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

    const second = await renderHookWithProviders(() => useStaticMap(OPTIONS), {
      queryClient: first.queryClient,
    });

    expect(second.result.current.data).toBe("file:///static-map.png");
    expect(StaticMapImageManager.createImage).toHaveBeenCalledTimes(1);
  });

  it("retries a failed image once before giving up", async () => {
    jest
      .mocked(StaticMapImageManager.createImage)
      .mockRejectedValue(new Error("snapshot failed"));

    const { result } = await renderHookWithProviders(() =>
      useStaticMap(OPTIONS),
    );

    await waitFor(() =>
      expect(StaticMapImageManager.createImage).toHaveBeenCalledTimes(1),
    );
    await act(() => jest.advanceTimersByTime(1000));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(StaticMapImageManager.createImage).toHaveBeenCalledTimes(2);
  });
});
