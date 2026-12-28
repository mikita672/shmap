import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PlaceDetails, SearchPlace } from "@/lib/api/geocoding";
import {
  addToSearchHistory,
  clearSearchHistory,
  getSearchHistory,
  removeFromSearchHistory,
} from "@/lib/storage/search-history";

const KEY = "@search-history/places";

function place(id: string, overrides: Partial<SearchPlace> = {}): SearchPlace {
  return {
    id,
    name: `Place ${id}`,
    displayName: `Address ${id}`,
    latitude: 52.2,
    longitude: 21.0,
    ...overrides,
  };
}

async function stored(): Promise<SearchPlace[]> {
  return JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("getSearchHistory", () => {
  it("is empty when nothing was saved", async () => {
    await expect(getSearchHistory()).resolves.toEqual([]);
  });

  it("returns saved places without details as they are", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));

    await expect(getSearchHistory()).resolves.toEqual([place("a"), place("b")]);
  });

  it("rebuilds the title and subtitle of places from their details", async () => {
    const details: PlaceDetails = {
      id: "N1",
      name: "Cafe A",
      displayName: "old",
      category: "Café",
      street: "Nowy Świat",
      housenumber: "5",
      city: "Warsaw",
      latitude: 52.23,
      longitude: 21.02,
    };
    // Saved by an older version, which showed no house number.
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify([
        place("N1", {
          name: "Cafe A",
          displayName: "Nowy Świat, Warsaw",
          details,
        }),
      ]),
    );

    await expect(getSearchHistory()).resolves.toEqual([
      {
        id: "N1",
        name: "Cafe A",
        displayName: "Nowy Świat 5, Warsaw",
        latitude: 52.23,
        longitude: 21.02,
        details,
      },
    ]);
  });

  it.each(["{not json", '"just a string"', "42"])(
    "is empty when the saved value %j is corrupted",
    async (raw) => {
      await AsyncStorage.setItem(KEY, raw);

      await expect(getSearchHistory()).resolves.toEqual([]);
    },
  );

  it("rejects when storage cannot be read", async () => {
    jest
      .mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error("disk I/O error"));

    await expect(getSearchHistory()).rejects.toThrow("disk I/O error");
  });
});

describe("addToSearchHistory", () => {
  it("puts the place first", async () => {
    await addToSearchHistory(place("a"));
    await addToSearchHistory(place("b"));

    expect((await stored()).map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("moves a place that is already saved to the top instead of duplicating it", async () => {
    await addToSearchHistory(place("a"));
    await addToSearchHistory(place("b"));
    await addToSearchHistory(place("a", { name: "Renamed" }));

    expect(await stored()).toEqual([
      place("a", { name: "Renamed" }),
      place("b"),
    ]);
  });

  it("keeps only the 5 most recent places", async () => {
    for (const id of ["1", "2", "3", "4", "5", "6"]) {
      await addToSearchHistory(place(id));
    }

    expect((await stored()).map(({ id }) => id)).toEqual([
      "6",
      "5",
      "4",
      "3",
      "2",
    ]);
  });

  it("keeps every place added at the same time", async () => {
    await Promise.all([
      addToSearchHistory(place("a")),
      addToSearchHistory(place("b")),
      addToSearchHistory(place("c")),
    ]);

    expect((await stored()).map(({ id }) => id)).toEqual(["c", "b", "a"]);
  });

  it("rejects a failed save and still saves the next place", async () => {
    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error("disk full"));

    await expect(addToSearchHistory(place("a"))).rejects.toThrow("disk full");
    await addToSearchHistory(place("b"));

    expect((await stored()).map(({ id }) => id)).toEqual(["b"]);
  });

  it("starts over from a corrupted history", async () => {
    await AsyncStorage.setItem(KEY, "{not json");

    await addToSearchHistory(place("a"));

    expect(await stored()).toEqual([place("a")]);
  });
});

describe("removeFromSearchHistory", () => {
  it("removes only the place with the id", async () => {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify([place("a"), place("b"), place("c")]),
    );

    await removeFromSearchHistory("b");

    expect(await stored()).toEqual([place("a"), place("c")]);
  });

  it("keeps a removal made while another place is being added", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));

    await Promise.all([
      addToSearchHistory(place("c")),
      removeFromSearchHistory("b"),
    ]);

    expect((await stored()).map(({ id }) => id)).toEqual(["c", "a"]);
  });

  it("keeps both removals made at the same time", async () => {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify([place("a"), place("b"), place("c")]),
    );

    await Promise.all([
      removeFromSearchHistory("a"),
      removeFromSearchHistory("b"),
    ]);

    expect((await stored()).map(({ id }) => id)).toEqual(["c"]);
  });

  it("rejects a failed removal and still saves the next change", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a"), place("b")]));
    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error("disk full"));

    await expect(removeFromSearchHistory("a")).rejects.toThrow("disk full");
    await removeFromSearchHistory("b");

    expect((await stored()).map(({ id }) => id)).toEqual(["a"]);
  });

  it("leaves the history unchanged for an unknown id", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a")]));

    await removeFromSearchHistory("zzz");

    expect(await stored()).toEqual([place("a")]);
  });
});

describe("clearSearchHistory", () => {
  it("removes the saved history", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a")]));

    await clearSearchHistory();

    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
    await expect(getSearchHistory()).resolves.toEqual([]);
  });

  it("stays empty when cleared while a place is being added", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([place("a")]));

    await Promise.all([addToSearchHistory(place("b")), clearSearchHistory()]);

    await expect(getSearchHistory()).resolves.toEqual([]);
  });
});
