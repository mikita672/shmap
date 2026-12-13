import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, waitFor } from "@testing-library/react-native";
import { useFocusEffect } from "expo-router";
import { toast } from "sonner-native";

import { useFriendsRoutes } from "@/hooks/useFriendsRoutes";
import { getFeedMap } from "@/lib/api/feed";
import { axiosError, axiosResponse, makeFeedRoute } from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/feed");
// The shared mock treats the screen as focused once; this test needs to fire later focus
// events itself, so it keeps the latest focus callback instead of running it.
jest.mock("expo-router", () => ({
  ...jest.requireActual<object>("@/test/mocks/expo-router"),
  useFocusEffect: jest.fn(),
}));

const KEY = "@shmap:map-layers/friends-routes";
let focusCallback: (() => void) | null = null;

async function focusScreen() {
  await act(() => {
    focusCallback?.();
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  focusCallback = null;
  jest.mocked(useFocusEffect).mockImplementation((callback) => {
    focusCallback = callback as () => void;
  });
});

describe("useFriendsRoutes", () => {
  it("stays off and does not load anything when the layer was never turned on", async () => {
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());

    await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());
    expect(result.current).toEqual(
      expect.objectContaining({ on: false, loading: false, routes: undefined }),
    );
    expect(getFeedMap).not.toHaveBeenCalled();
  });

  it("loads the routes when the layer was left on, without announcing an empty map", async () => {
    await AsyncStorage.setItem(KEY, "on");
    let respond!: () => void;
    jest.mocked(getFeedMap).mockReturnValue(
      new Promise((resolve) => {
        respond = () => resolve(axiosResponse({ routes: [] }));
      }),
    );

    const { result } = await renderHookWithProviders(() => useFriendsRoutes());

    await waitFor(() => expect(result.current.on).toBe(true));
    expect(result.current.loading).toBe(true);
    expect(result.current.routes).toBeUndefined();
    await act(() => respond());
    await waitFor(() => expect(result.current.routes).toEqual([]));
    expect(result.current.loading).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it("turns on, loads the routes and stores the choice", async () => {
    const routes = [makeFeedRoute({ id: 1 })];
    jest.mocked(getFeedMap).mockResolvedValue(axiosResponse({ routes }));
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());

    await act(() => result.current.toggle());

    expect(result.current.on).toBe(true);
    await waitFor(() => expect(result.current.routes).toEqual(routes));
    expect(toast).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(KEY)).toBe("on");
  });

  it("tells the user when friends have no routes after turning the layer on", async () => {
    jest.mocked(getFeedMap).mockResolvedValue(axiosResponse({ routes: [] }));
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());

    await act(() => result.current.toggle());

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith("No friends' routes yet"),
    );
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("hides the routes when turned off", async () => {
    await AsyncStorage.setItem(KEY, "on");
    jest
      .mocked(getFeedMap)
      .mockResolvedValue(axiosResponse({ routes: [makeFeedRoute()] }));
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());
    await waitFor(() => expect(result.current.routes).toHaveLength(1));

    await act(() => result.current.toggle());

    expect(result.current).toEqual(
      expect.objectContaining({ on: false, loading: false, routes: undefined }),
    );
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(KEY)).toBe("off"),
    );
  });

  it("turns itself off with an error toast when the routes cannot be loaded", async () => {
    jest.mocked(getFeedMap).mockRejectedValue(axiosError(500));
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());

    await act(() => result.current.toggle());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't load friends' routes"),
    );
    await waitFor(() => expect(result.current.on).toBe(false));
    expect(toast).not.toHaveBeenCalled();
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(KEY)).toBe("off"),
    );
  });

  it("does not repeat the old error when turned on again, and reports a new failure", async () => {
    jest.mocked(getFeedMap).mockRejectedValue(axiosError(500));
    const { result } = await renderHookWithProviders(() => useFriendsRoutes());
    await act(() => result.current.toggle());
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.on).toBe(false));

    await act(() => result.current.toggle());

    // While the retry is in flight the old error is still in the cache.
    expect(result.current.on).toBe(true);
    expect(toast.error).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(getFeedMap).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.on).toBe(false));
  });

  it("keeps showing loaded routes when a later refresh fails", async () => {
    const routes = [makeFeedRoute()];
    jest.mocked(getFeedMap).mockResolvedValueOnce(axiosResponse({ routes }));
    const queryClient = createTestQueryClient();
    const { result } = await renderHookWithProviders(() => useFriendsRoutes(), {
      queryClient,
    });
    await act(() => result.current.toggle());
    await waitFor(() => expect(result.current.routes).toEqual(routes));

    jest.mocked(getFeedMap).mockRejectedValueOnce(axiosError(500));
    await act(() => queryClient.refetchQueries({ queryKey: ["feed", "map"] }));

    expect(queryClient.getQueryState(["feed", "map"])?.status).toBe("error");
    await waitFor(() => expect(result.current.on).toBe(true));
    expect(result.current.routes).toEqual(routes);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("refetches stale routes when the screen is focused again while on", async () => {
    await AsyncStorage.setItem(KEY, "on");
    jest.mocked(getFeedMap).mockResolvedValue(axiosResponse({ routes: [] }));
    const queryClient = createTestQueryClient();
    const { result } = await renderHookWithProviders(() => useFriendsRoutes(), {
      queryClient,
    });
    await waitFor(() => expect(result.current.routes).toEqual([]));
    const refetch = jest.spyOn(queryClient, "refetchQueries");

    await focusScreen(); // first focus is skipped by useRefreshOnFocus
    await focusScreen();

    expect(refetch).toHaveBeenCalledWith({
      queryKey: ["feed", "map"],
      exact: true,
      stale: true,
    });
  });

  it("does not refetch on focus while off", async () => {
    const queryClient = createTestQueryClient();
    await renderHookWithProviders(() => useFriendsRoutes(), { queryClient });
    await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());
    const refetch = jest.spyOn(queryClient, "refetchQueries");

    await focusScreen();
    await focusScreen();

    expect(refetch).not.toHaveBeenCalled();
    expect(getFeedMap).not.toHaveBeenCalled();
  });
});
