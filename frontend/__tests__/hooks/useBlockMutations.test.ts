import { act, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import { useBlockUser, useUnblockUser } from "@/hooks/useBlockMutations";
import { blockUser, unblockUser } from "@/lib/api/blocks";
import {
  axiosError,
  axiosResponse,
  makeUser,
  networkError,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/blocks");

const anna = makeUser({ id: 2, firstName: "Anna" });

function invalidatedFilters(spy: jest.SpyInstance) {
  return spy.mock.calls.map(([filters]) => filters);
}

describe("useBlockUser", () => {
  const BLOCK_INVALIDATIONS = [
    { queryKey: ["feed"], refetchType: "none" },
    { queryKey: ["friends"] },
    { queryKey: ["profiles"] },
    { queryKey: ["friend-activity"] },
    { queryKey: ["friend-suggestions"] },
    { queryKey: ["users", "search"] },
    { queryKey: ["friend-requests"] },
    { queryKey: ["blocks"] },
  ];

  it("blocks the user by id and confirms with their first name", async () => {
    jest.mocked(blockUser).mockResolvedValue(axiosResponse(undefined));
    const { result } = await renderHookWithProviders(() => useBlockUser());

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(blockUser).toHaveBeenCalledWith(2);
    expect(toast.success).toHaveBeenCalledWith("Anna blocked");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("refreshes every list a blocked user can appear in", async () => {
    jest.mocked(blockUser).mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useBlockUser(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(BLOCK_INVALIDATIONS),
    );
    expect(invalidate).toHaveBeenCalledTimes(BLOCK_INVALIDATIONS.length);
  });

  it("shows the server's message and still refreshes when it fails", async () => {
    jest
      .mocked(blockUser)
      .mockRejectedValue(axiosError(500, { message: "Try again later" }));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useBlockUser(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Try again later");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(BLOCK_INVALIDATIONS),
    );
  });

  it("falls back to a generic message when the error has none", async () => {
    jest.mocked(blockUser).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() => useBlockUser());

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Couldn't block this user");
  });
});

describe("useUnblockUser", () => {
  const UNBLOCK_INVALIDATIONS = [
    { queryKey: ["blocks"] },
    { queryKey: ["profiles"] },
    { queryKey: ["friend-suggestions"] },
    { queryKey: ["users", "search"] },
  ];

  it("unblocks the user by id, confirms and refreshes the affected lists", async () => {
    jest.mocked(unblockUser).mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUnblockUser(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(unblockUser).toHaveBeenCalledWith(2);
    expect(toast.success).toHaveBeenCalledWith("Anna unblocked");
    expect(invalidatedFilters(invalidate)).toEqual(
      expect.arrayContaining(UNBLOCK_INVALIDATIONS),
    );
    expect(invalidate).toHaveBeenCalledTimes(UNBLOCK_INVALIDATIONS.length);
  });

  it("treats an already removed block (BLOCK_NOT_FOUND) as a successful unblock", async () => {
    jest.mocked(unblockUser).mockRejectedValue(
      axiosError(404, {
        code: "BLOCK_NOT_FOUND",
        message: "Block not found",
      }),
    );
    const { result } = await renderHookWithProviders(() => useUnblockUser());

    await act(() => result.current.mutate(anna));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(toast.success).toHaveBeenCalledWith("Anna unblocked");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a server error",
      axiosError(500, { message: "Try again later" }),
      "Try again later",
    ],
    [
      "no connection",
      networkError(),
      "Unable to connect to the server. Please check your internet connection.",
    ],
    ["an error without a message", new Error(""), "Couldn't unblock this user"],
  ])(
    "shows an error toast and still refreshes on %s",
    async (_, error, message) => {
      jest.mocked(unblockUser).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useUnblockUser(),
      );
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await act(() => result.current.mutate(anna));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBe(error);
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(message);
      expect(invalidatedFilters(invalidate)).toEqual(
        expect.arrayContaining(UNBLOCK_INVALIDATIONS),
      );
    },
  );
});
