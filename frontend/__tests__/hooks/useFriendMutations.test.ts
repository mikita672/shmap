import { act, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import {
  useRemoveFriend,
  useSetFavorite,
  useSetMuted,
} from "@/hooks/useFriendMutations";
import {
  addFavorite,
  muteFriend,
  removeFavorite,
  removeFriend,
  unmuteFriend,
} from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeUser,
  networkError,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friends");

const anna = makeUser({ id: 2, firstName: "Anna" });

function invalidatedFilters(spy: jest.SpyInstance) {
  return spy.mock.calls.map(([filters]) => filters);
}

const FEED_STALE = { queryKey: ["feed"], refetchType: "none" };

describe("useSetFavorite", () => {
  it.each([
    [true, addFavorite, removeFavorite],
    [false, removeFavorite, addFavorite],
  ])(
    "favorite=%s calls the matching endpoint",
    async (favorite, expected, other) => {
      jest.mocked(expected).mockResolvedValue(axiosResponse(undefined));
      const { result } = await renderHookWithProviders(() => useSetFavorite());

      await act(() => result.current.mutate({ friendId: 2, favorite }));

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(expected).toHaveBeenCalledWith(2);
      expect(other).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    },
  );

  it("marks the feed stale and refreshes friends and profiles after a change", async () => {
    jest.mocked(addFavorite).mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSetFavorite(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ friendId: 2, favorite: true }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([
        FEED_STALE,
        { queryKey: ["profiles"] },
        { queryKey: ["friends"] },
      ]),
    );
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("shows the server's message and still refreshes when it fails", async () => {
    jest
      .mocked(removeFavorite)
      .mockRejectedValue(axiosError(404, { message: "Friend not found" }));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSetFavorite(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ friendId: 2, favorite: false }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Friend not found");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([
        FEED_STALE,
        { queryKey: ["profiles"] },
        { queryKey: ["friends"] },
      ]),
    );
  });

  it("falls back to a generic message when the error has none", async () => {
    jest.mocked(addFavorite).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() => useSetFavorite());

    await act(() => result.current.mutate({ friendId: 2, favorite: true }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Couldn't update favorites");
  });
});

describe("useSetMuted", () => {
  it.each([
    [true, muteFriend, unmuteFriend, "Anna's routes muted"],
    [false, unmuteFriend, muteFriend, "Anna's routes unmuted"],
  ])(
    "muted=%s calls the matching endpoint and confirms with a toast",
    async (muted, expected, other, message) => {
      jest.mocked(expected).mockResolvedValue(axiosResponse(undefined));
      const { result } = await renderHookWithProviders(() => useSetMuted());

      await act(() => result.current.mutate({ friend: anna, muted }));

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(expected).toHaveBeenCalledWith(2);
      expect(other).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith(message);
    },
  );

  it("marks the feed stale and refreshes friends and profiles after a change", async () => {
    jest.mocked(muteFriend).mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSetMuted(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ friend: anna, muted: true }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([
        FEED_STALE,
        { queryKey: ["profiles"] },
        { queryKey: ["friends"] },
      ]),
    );
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("shows an error toast instead of a success toast when it fails", async () => {
    jest.mocked(muteFriend).mockRejectedValue(networkError());
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSetMuted(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ friend: anna, muted: true }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Unable to connect to the server. Please check your internet connection.",
    );
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("falls back to a generic message when the error has none", async () => {
    jest.mocked(unmuteFriend).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() => useSetMuted());

    await act(() => result.current.mutate({ friend: anna, muted: false }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Couldn't update muted routes");
  });
});

describe("useRemoveFriend", () => {
  const REMOVE_INVALIDATIONS = [
    FEED_STALE,
    { queryKey: ["friends"] },
    { queryKey: ["profiles"] },
    { queryKey: ["friend-activity"] },
    { queryKey: ["friend-suggestions"] },
    { queryKey: ["users", "search"] },
  ];

  it("removes the friend and refreshes everything that depends on the friendship", async () => {
    jest.mocked(removeFriend).mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useRemoveFriend(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(jest.mocked(removeFriend).mock.calls[0][0]).toBe(2);
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(REMOVE_INVALIDATIONS),
    );
    expect(invalidate).toHaveBeenCalledTimes(REMOVE_INVALIDATIONS.length);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows the server's message and still refreshes when it fails", async () => {
    jest
      .mocked(removeFriend)
      .mockRejectedValue(axiosError(500, { message: "Try again later" }));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useRemoveFriend(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Try again later");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(REMOVE_INVALIDATIONS),
    );
  });

  it("falls back to a generic message when the error has none", async () => {
    jest.mocked(removeFriend).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() => useRemoveFriend());

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Couldn't remove the friend");
  });
});
