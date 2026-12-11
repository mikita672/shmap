import { act, waitFor } from "@testing-library/react-native";

import { useReverseGeocoding } from "@/hooks/useReverseGeocoding";
import { reverseGeocode, type PlaceDetails } from "@/lib/api/geocoding";
import { networkError } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

// Only the request is mocked; droppedPin stays real.
jest.mock("@/lib/api/geocoding", () => ({
  ...jest.requireActual<object>("@/lib/api/geocoding"),
  reverseGeocode: jest.fn(),
}));

const PLACE: PlaceDetails = {
  id: "W42",
  name: "Palace of Culture",
  displayName: "plac Defilad 1, Warszawa",
  category: "Attraction",
  latitude: 52.2319,
  longitude: 21.0067,
};

// The hook keeps unused results for 5 minutes; fake timers keep that gc timer from
// outliving the test.
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useReverseGeocoding", () => {
  it("does nothing without coordinates", async () => {
    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding(null),
    );

    expect(result.current).toEqual({
      place: null,
      isLoading: false,
      isEmpty: false,
      isError: false,
      refetch: expect.any(Function),
    });
    expect(reverseGeocode).not.toHaveBeenCalled();
  });

  it("looks up the place at coordinates rounded to 5 decimals", async () => {
    jest.mocked(reverseGeocode).mockResolvedValue(PLACE);

    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding({ lat: 52.231912345, lon: 21.006749999 }),
    );

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.place).toEqual(PLACE));
    expect(reverseGeocode).toHaveBeenCalledWith({
      lat: 52.23191,
      lon: 21.00675,
      lang: "en",
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isEmpty).toBe(false);
  });

  it("passes the requested language", async () => {
    jest.mocked(reverseGeocode).mockResolvedValue(PLACE);

    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding({ lat: 52.1, lon: 21.1 }, { lang: "pl" }),
    );

    await waitFor(() => expect(result.current.place).toEqual(PLACE));
    expect(reverseGeocode).toHaveBeenCalledWith({
      lat: 52.1,
      lon: 21.1,
      lang: "pl",
    });
  });

  it("falls back to a dropped pin when nothing is found", async () => {
    jest.mocked(reverseGeocode).mockResolvedValue(null);

    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding({ lat: 52.1, lon: 21.1 }),
    );

    await waitFor(() => expect(result.current.place).not.toBeNull());
    expect(result.current.place).toEqual(
      expect.objectContaining({
        name: "Dropped Pin",
        latitude: 52.1,
        longitude: 21.1,
      }),
    );
    expect(result.current.isEmpty).toBe(false);
  });

  it("reports an empty result when the fallback is turned off", async () => {
    jest.mocked(reverseGeocode).mockResolvedValue(null);

    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding({ lat: 52.1, lon: 21.1 }, { useFallback: false }),
    );

    await waitFor(() => expect(result.current.isEmpty).toBe(true));
    expect(result.current.place).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it("retries once after a second, then reports the error and can be refetched", async () => {
    jest.mocked(reverseGeocode).mockRejectedValue(networkError());

    const { result } = await renderHookWithProviders(() =>
      useReverseGeocoding({ lat: 52.1, lon: 21.1 }),
    );

    await waitFor(() => expect(reverseGeocode).toHaveBeenCalledTimes(1));
    await act(() => jest.advanceTimersByTime(999));
    expect(reverseGeocode).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTime(1));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(reverseGeocode).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual(
      expect.objectContaining({
        place: null,
        isLoading: false,
        isEmpty: false,
      }),
    );

    jest.mocked(reverseGeocode).mockResolvedValue(PLACE);
    await act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.place).toEqual(PLACE));
    expect(result.current.isError).toBe(false);
  });
});
