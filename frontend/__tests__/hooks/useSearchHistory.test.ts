import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useSearchHistory } from "@/hooks/useSearchHistory";
import type { SearchPlace } from "@/lib/api/geocoding";

const KEY = "@search-history/places";

function place(id: string): SearchPlace {
  return {
    id,
    name: `Place ${id}`,
    displayName: `Street ${id}`,
    latitude: 52,
    longitude: 21,
  };
}

async function stored(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as SearchPlace[]).map((item) => item.id) : [];
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("useSearchHistory", () => {
  it("starts empty and loads the stored history", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));

    const { result } = await renderHook(() => useSearchHistory());

    await waitFor(() =>
      expect(result.current.history.map((item) => item.id)).toEqual(["a", "b"]),
    );
  });

  it("puts a searched place first and stores it", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a")]));
    const { result } = await renderHook(() => useSearchHistory());
    await waitFor(() => expect(result.current.history).toHaveLength(1));

    await act(() => result.current.addPlace(place("b")));

    expect(result.current.history.map((item) => item.id)).toEqual(["b", "a"]);
    expect(await stored()).toEqual(["b", "a"]);
  });

  it("moves a place searched again to the top without duplicating it", async () => {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify([place("a"), place("b"), place("c")]),
    );
    const { result } = await renderHook(() => useSearchHistory());
    await waitFor(() => expect(result.current.history).toHaveLength(3));

    await act(() => result.current.addPlace(place("c")));

    expect(result.current.history.map((item) => item.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(await stored()).toEqual(["c", "a", "b"]);
  });

  // Actual: the hook keeps up to 20 places in memory (slice(0, 20)) while
  // lib/storage/search-history keeps only 5 (MAX_HISTORY_ITEMS), so the list shown in the
  // search bar grows past 5 during a session and shrinks back to 5 after a restart.
  // Expected: the hook shows the same 5 places it stores.
  it.failing(
    "[BUG SCRUM-183] shows no more places than the history keeps (5)",
    async () => {
      const { result } = await renderHook(() => useSearchHistory());
      await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());

      for (const id of ["1", "2", "3", "4", "5", "6", "7"]) {
        await act(() => result.current.addPlace(place(id)));
      }

      expect(await stored()).toEqual(["7", "6", "5", "4", "3"]);
      expect(result.current.history.map((item) => item.id)).toEqual([
        "7",
        "6",
        "5",
        "4",
        "3",
      ]);
    },
  );

  it("removes one place", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));
    const { result } = await renderHook(() => useSearchHistory());
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    await act(() => result.current.removePlace("a"));

    expect(result.current.history.map((item) => item.id)).toEqual(["b"]);
    expect(await stored()).toEqual(["b"]);
  });

  it("clears the whole history", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));
    const { result } = await renderHook(() => useSearchHistory());
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    await act(() => result.current.clearAll());

    expect(result.current.history).toEqual([]);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });
});
