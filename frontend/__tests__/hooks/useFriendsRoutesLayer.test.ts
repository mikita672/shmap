import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useFriendsRoutesLayer } from "@/hooks/useFriendsRoutesLayer";

const KEY = "@shmap:map-layers/friends-routes";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("useFriendsRoutesLayer", () => {
  it("starts off when nothing was stored", async () => {
    const { result } = await renderHook(() => useFriendsRoutesLayer());

    await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalledWith(KEY));
    expect(result.current[0]).toBe(false);
  });

  it("restores the stored choice", async () => {
    await AsyncStorage.setItem(KEY, "on");

    const { result } = await renderHook(() => useFriendsRoutesLayer());

    await waitFor(() => expect(result.current[0]).toBe(true));
  });

  it("switches the layer and stores the choice", async () => {
    const { result } = await renderHook(() => useFriendsRoutesLayer());

    await act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(KEY)).toBe("on"),
    );

    await act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(KEY)).toBe("off"),
    );
  });

  it("keeps the user's choice when the stored value arrives later", async () => {
    const stored = deferred<string | null>();
    jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(stored.promise);

    const { result } = await renderHook(() => useFriendsRoutesLayer());
    await act(() => result.current[1](true));

    await act(async () => {
      stored.resolve("off");
      await stored.promise;
    });

    expect(result.current[0]).toBe(true);
  });

  it("ignores the stored value after unmount", async () => {
    const stored = deferred<string | null>();
    jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(stored.promise);
    const { result, unmount } = await renderHook(() => useFriendsRoutesLayer());

    await unmount();
    await act(async () => {
      stored.resolve("on");
      await stored.promise;
    });

    expect(result.current[0]).toBe(false);
  });
});
