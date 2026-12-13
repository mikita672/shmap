import { act, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useDeclineFriendRequest,
  useSendFriendRequest,
} from "@/hooks/useFriendRequestMutations";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { axiosError, axiosResponse, networkError } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-requests");

function invalidatedFilters(spy: jest.SpyInstance) {
  return spy.mock.calls.map(([filters]) => filters);
}

const REQUESTS = { queryKey: ["friend-requests"] };
const SEARCH = { queryKey: ["users", "search"] };
const PROFILES = { queryKey: ["profiles"] };
/** What changes when two people become (or might have become) friends. */
const FRIENDSHIPS = [
  { queryKey: ["friend-suggestions"] },
  { queryKey: ["friends"] },
  { queryKey: ["friend-activity"] },
  { queryKey: ["feed"], refetchType: "none" },
];

const notFound = () =>
  axiosError(404, {
    code: "FRIEND_REQUEST_NOT_FOUND",
    message: "Friend request not found",
  });

describe("useSendFriendRequest", () => {
  it("sends the request and refreshes requests, search and profiles only", async () => {
    const response = { outcome: "REQUEST_SENT" as const, requestId: 10 };
    jest.mocked(sendFriendRequest).mockResolvedValue(axiosResponse(response));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSendFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sendFriendRequest).toHaveBeenCalledWith(2);
    expect(result.current.data).toEqual(response);
    expect(toast.success).not.toHaveBeenCalled();
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([REQUESTS, SEARCH, PROFILES]),
    );
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("announces a new friendship when the other person had already asked", async () => {
    const response = { outcome: "BECAME_FRIENDS" as const, requestId: null };
    jest.mocked(sendFriendRequest).mockResolvedValue(axiosResponse(response));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useSendFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(toast.success).toHaveBeenCalledWith("You're now friends");
    const expected = [REQUESTS, SEARCH, PROFILES, ...FRIENDSHIPS];
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(expected),
    );
    expect(invalidate).toHaveBeenCalledTimes(expected.length);
  });

  it.each([
    [
      "a server error",
      axiosError(409, { message: "Request already sent" }),
      "Request already sent",
    ],
    [
      "no connection",
      networkError(),
      "Unable to connect to the server. Please check your internet connection.",
    ],
    ["an error without a message", new Error(""), "Couldn't send the request"],
  ])(
    "shows an error toast and refreshes everything on %s",
    async (_, error, message) => {
      jest.mocked(sendFriendRequest).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useSendFriendRequest(),
      );
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await act(() => result.current.mutate(2));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(toast.error).toHaveBeenCalledWith(message);
      expect(toast.success).not.toHaveBeenCalled();
      const expected = [REQUESTS, SEARCH, PROFILES, ...FRIENDSHIPS];
      expect(invalidatedFilters(invalidate)).toEqual(
        expect.arrayContaining(expected),
      );
      expect(invalidate).toHaveBeenCalledTimes(expected.length);
    },
  );
});

describe("useAcceptFriendRequest", () => {
  const ACCEPT_INVALIDATIONS = [
    REQUESTS,
    { queryKey: ["friends"] },
    { queryKey: ["friend-activity"] },
    { queryKey: ["feed"], refetchType: "none" },
    SEARCH,
    PROFILES,
  ];

  it("accepts the request and refreshes the friendship lists", async () => {
    jest
      .mocked(acceptFriendRequest)
      .mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useAcceptFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(10));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(jest.mocked(acceptFriendRequest).mock.calls[0][0]).toBe(10);
    expect(toast.error).not.toHaveBeenCalled();
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(ACCEPT_INVALIDATIONS),
    );
    expect(invalidate).toHaveBeenCalledTimes(ACCEPT_INVALIDATIONS.length);
  });

  it.each([
    ["a gone request", notFound(), "Friend request not found"],
    [
      "an error without a message",
      new Error(""),
      "Couldn't accept the request",
    ],
  ])(
    "shows an error toast and still refreshes on %s",
    async (_, error, message) => {
      jest.mocked(acceptFriendRequest).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useAcceptFriendRequest(),
      );
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await act(() => result.current.mutate(10));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(toast.error).toHaveBeenCalledWith(message);
      expect(invalidatedFilters(invalidate)).toEqual(
        expect.arrayContaining(ACCEPT_INVALIDATIONS),
      );
    },
  );
});

describe("useDeclineFriendRequest", () => {
  it("declines the request and refreshes only requests and profiles", async () => {
    jest
      .mocked(declineFriendRequest)
      .mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useDeclineFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(10));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(declineFriendRequest).toHaveBeenCalledWith(10);
    expect(result.current.data).toBe("REMOVED");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([REQUESTS, PROFILES]),
    );
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("treats a request that is already gone as done and refreshes everything it may have become", async () => {
    jest.mocked(declineFriendRequest).mockRejectedValue(notFound());
    const { result, queryClient } = await renderHookWithProviders(() =>
      useDeclineFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(10));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBe("ALREADY_GONE");
    expect(toast.error).not.toHaveBeenCalled();
    const expected = [REQUESTS, PROFILES, SEARCH, ...FRIENDSHIPS];
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(expected),
    );
    expect(invalidate).toHaveBeenCalledTimes(expected.length);
  });

  it.each([
    [
      "a server error",
      axiosError(500, { message: "Try again later" }),
      "Try again later",
    ],
    [
      "an error without a message",
      new Error(""),
      "Couldn't decline the request",
    ],
  ])(
    "shows an error toast and refreshes everything on %s",
    async (_, error, message) => {
      jest.mocked(declineFriendRequest).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useDeclineFriendRequest(),
      );
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await act(() => result.current.mutate(10));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBe(error);
      expect(toast.error).toHaveBeenCalledWith(message);
      const expected = [REQUESTS, PROFILES, SEARCH, ...FRIENDSHIPS];
      expect(invalidatedFilters(invalidate)).toEqual(
        expect.arrayContaining(expected),
      );
      expect(invalidate).toHaveBeenCalledTimes(expected.length);
    },
  );
});

describe("useCancelFriendRequest", () => {
  it("cancels the request and refreshes requests, search and profiles only", async () => {
    jest
      .mocked(cancelFriendRequest)
      .mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useCancelFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(10));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(cancelFriendRequest).toHaveBeenCalledWith(10);
    expect(result.current.data).toBe("REMOVED");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining([REQUESTS, SEARCH, PROFILES]),
    );
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("treats a request that is already gone (maybe accepted) as done and refreshes friendships", async () => {
    jest.mocked(cancelFriendRequest).mockRejectedValue(notFound());
    const { result, queryClient } = await renderHookWithProviders(() =>
      useCancelFriendRequest(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(10));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBe("ALREADY_GONE");
    expect(toast.error).not.toHaveBeenCalled();
    const expected = [REQUESTS, SEARCH, PROFILES, ...FRIENDSHIPS];
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(expected),
    );
    expect(invalidate).toHaveBeenCalledTimes(expected.length);
  });

  it.each([
    [
      "a server error",
      axiosError(500, { message: "Try again later" }),
      "Try again later",
    ],
    [
      "an error without a message",
      new Error(""),
      "Couldn't cancel the request",
    ],
  ])(
    "shows an error toast and refreshes everything on %s",
    async (_, error, message) => {
      jest.mocked(cancelFriendRequest).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useCancelFriendRequest(),
      );
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await act(() => result.current.mutate(10));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(toast.error).toHaveBeenCalledWith(message);
      const expected = [REQUESTS, SEARCH, PROFILES, ...FRIENDSHIPS];
      expect(invalidatedFilters(invalidate)).toEqual(
        expect.arrayContaining(expected),
      );
      expect(invalidate).toHaveBeenCalledTimes(expected.length);
    },
  );
});
