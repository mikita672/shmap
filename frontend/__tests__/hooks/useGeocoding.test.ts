import { act, waitFor } from "@testing-library/react-native";

import { useGeocoding } from "@/hooks/useGeocoding";
import { searchPlaces, type PhotonFeature } from "@/lib/api/geocoding";
import { networkError } from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

// Only the request is mocked; featureToPlace stays real.
jest.mock("@/lib/api/geocoding", () => ({
  ...jest.requireActual<object>("@/lib/api/geocoding"),
  searchPlaces: jest.fn(),
}));

function feature(osmId: number, name: string): PhotonFeature {
  return {
    geometry: { coordinates: [21.01, 52.23] },
    properties: {
      osm_id: osmId,
      osm_type: "N",
      osm_key: "amenity",
      osm_value: "cafe",
      name,
      city: "Warszawa",
      country: "Poland",
    },
  };
}

type Props = { query: string; active?: boolean; lat?: number; lon?: number };

async function renderGeocoding(
  initialProps: Props,
  queryClient = createTestQueryClient(),
) {
  return renderHookWithProviders(
    ({ query, active, lat, lon }: Props) =>
      useGeocoding(query, lat === undefined ? undefined : { lat, lon }, active),
    { initialProps, queryClient },
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(searchPlaces).mockResolvedValue([feature(1, "Cafe Nowy Swiat")]);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useGeocoding", () => {
  it("does not search for fewer than two characters", async () => {
    const { result } = await renderGeocoding({ query: " a " });

    await act(() => jest.advanceTimersByTime(1000));

    expect(searchPlaces).not.toHaveBeenCalled();
    expect(result.current.results).toEqual([]);
    expect(result.current.isSearching).toBe(false);
  });

  it("searches the initial query at once and maps the results to places", async () => {
    const { result } = await renderGeocoding({
      query: "cafe",
      lat: 52.2,
      lon: 21.0,
    });

    expect(result.current.isSearching).toBe(true);
    expect(result.current.results).toEqual([]);
    await waitFor(() => expect(result.current.results).toHaveLength(1));
    expect(searchPlaces).toHaveBeenCalledWith({
      query: "cafe",
      lat: 52.2,
      lon: 21.0,
    });
    expect(result.current.results[0]).toEqual(
      expect.objectContaining({
        id: "N1",
        name: "Cafe Nowy Swiat",
        displayName: "Warszawa, Poland",
      }),
    );
    expect(result.current.isSearching).toBe(false);
  });

  it("waits 350 ms after the last keystroke before searching", async () => {
    const { rerender } = await renderGeocoding({ query: "" });

    await rerender({ query: "ca" });
    await act(() => jest.advanceTimersByTime(200));
    await rerender({ query: "caf" });
    await act(() => jest.advanceTimersByTime(349));
    expect(searchPlaces).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(1));
    await waitFor(() => expect(searchPlaces).toHaveBeenCalledTimes(1));
    expect(searchPlaces).toHaveBeenCalledWith({
      query: "caf",
      lat: undefined,
      lon: undefined,
    });
  });

  it("says when the query is ahead of the last search", async () => {
    const { result, rerender } = await renderGeocoding({ query: "cafe" });
    expect(result.current.isDebouncing).toBe(false);

    await rerender({ query: "cafes" });
    expect(result.current.isDebouncing).toBe(true);

    await act(() => jest.advanceTimersByTime(350));
    expect(result.current.isDebouncing).toBe(false);
  });

  it("returns no results while inactive, even when they are cached", async () => {
    const queryClient = createTestQueryClient();
    const { result, rerender } = await renderGeocoding(
      { query: "cafe" },
      queryClient,
    );
    await waitFor(() => expect(result.current.results).toHaveLength(1));

    await rerender({ query: "cafe", active: false });

    expect(result.current.results).toEqual([]);
    expect(result.current.isSearching).toBe(false);
  });

  it("exposes the search error", async () => {
    const error = networkError();
    jest.mocked(searchPlaces).mockRejectedValue(error);

    const { result } = await renderGeocoding({ query: "cafe" });

    await waitFor(() => expect(result.current.error).toBe(error));
    expect(result.current.results).toEqual([]);
  });

  describe("searchNow", () => {
    it("skips the debounce and resolves with the results", async () => {
      const { result, rerender } = await renderGeocoding({ query: "" });
      await rerender({ query: "cafe", lat: 52.2, lon: 21.0 });

      let places: Awaited<ReturnType<typeof result.current.searchNow>> = [];
      await act(async () => {
        places = await result.current.searchNow();
      });

      expect(places).toEqual([expect.objectContaining({ id: "N1" })]);
      expect(searchPlaces).toHaveBeenCalledWith({
        query: "cafe",
        lat: 52.2,
        lon: 21.0,
      });
      await waitFor(() => expect(result.current.results).toEqual(places));
      expect(searchPlaces).toHaveBeenCalledTimes(1);
    });

    it("reuses results that are already cached", async () => {
      const { result } = await renderGeocoding({ query: "cafe" });
      await waitFor(() => expect(result.current.results).toHaveLength(1));

      let places: Awaited<ReturnType<typeof result.current.searchNow>> = [];
      await act(async () => {
        places = await result.current.searchNow();
      });

      expect(places).toEqual(result.current.results);
      expect(searchPlaces).toHaveBeenCalledTimes(1);
    });

    it("resolves with nothing for a too-short query", async () => {
      const { result } = await renderGeocoding({ query: "c" });

      let places:
        Awaited<ReturnType<typeof result.current.searchNow>> | undefined;
      await act(async () => {
        places = await result.current.searchNow();
      });

      expect(places).toEqual([]);
      expect(searchPlaces).not.toHaveBeenCalled();
    });
  });
});
