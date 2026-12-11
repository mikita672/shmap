import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  getFriendsRoutesLayer,
  setFriendsRoutesLayer,
} from "@/lib/storage/map-layers";

const KEY = "@shmap:map-layers/friends-routes";

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("friends routes layer setting", () => {
  it("is off when nothing was saved", async () => {
    await expect(getFriendsRoutesLayer()).resolves.toBe(false);
  });

  it.each([
    [true, "on"],
    [false, "off"],
  ])("saves %s as %j and reads it back", async (on, stored) => {
    await setFriendsRoutesLayer(on);

    await expect(AsyncStorage.getItem(KEY)).resolves.toBe(stored);
    await expect(getFriendsRoutesLayer()).resolves.toBe(on);
  });

  it("treats an unexpected stored value as off", async () => {
    await AsyncStorage.setItem(KEY, "true");

    await expect(getFriendsRoutesLayer()).resolves.toBe(false);
  });

  it("is off when storage cannot be read", async () => {
    jest
      .mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error("disk I/O error"));

    await expect(getFriendsRoutesLayer()).resolves.toBe(false);
  });

  it("ignores a failed save", async () => {
    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error("disk full"));

    await expect(setFriendsRoutesLayer(true)).resolves.toBeUndefined();
    await expect(getFriendsRoutesLayer()).resolves.toBe(false);
  });
});
