import { waitFor } from "@testing-library/react-native";

import {
  mutualFriendsQueryOptions,
  useMutualFriends,
} from "@/hooks/useMutualFriends";
import { getMutualFriends } from "@/lib/api/profiles";
import {
  axiosError,
  axiosResponse,
  makePublicProfile,
  makeUser,
} from "@/test/fixtures";
import {
  createTestQueryClient,
  flushPromises,
  renderHookWithProviders,
} from "@/test/utils";

jest.mock("@/lib/api/profiles");

/** Retries without the default back-off, so retried requests are visible at once. */
function createClient() {
  const queryClient = createTestQueryClient();
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
  });
  queryClient.setQueryData(["profiles", "anna"], makePublicProfile());
  return queryClient;
}

describe("useMutualFriends", () => {
  it("loads the mutual friends into the ['profiles', username, 'mutual-friends'] query", async () => {
    const mutual = [makeUser({ id: 4 }), makeUser({ id: 5 })];
    jest.mocked(getMutualFriends).mockResolvedValue(axiosResponse(mutual));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useMutualFriends("anna"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getMutualFriends).toHaveBeenCalledWith("anna");
    expect(result.current.data).toEqual(mutual);
    expect(mutualFriendsQueryOptions("anna").queryKey).toEqual([
      "profiles",
      "anna",
      "mutual-friends",
    ]);
    expect(
      queryClient.getQueryData(["profiles", "anna", "mutual-friends"]),
    ).toEqual(mutual);
  });

  it("does not fetch while disabled", async () => {
    const { result } = await renderHookWithProviders(() =>
      useMutualFriends("anna", false),
    );
    await flushPromises();

    expect(result.current.fetchStatus).toBe("idle");
    expect(getMutualFriends).not.toHaveBeenCalled();
  });

  it("gives up at once when the user is gone and refreshes their profile", async () => {
    const error = axiosError(404, { code: "USER_NOT_FOUND" });
    jest.mocked(getMutualFriends).mockRejectedValue(error);
    const queryClient = createClient();

    const { result } = await renderHookWithProviders(
      () => useMutualFriends("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getMutualFriends).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      true,
    );
  });

  it("retries other errors twice before failing, without touching the profile", async () => {
    const error = axiosError(500, { message: "Boom" });
    jest.mocked(getMutualFriends).mockRejectedValue(error);
    const queryClient = createClient();

    const { result } = await renderHookWithProviders(
      () => useMutualFriends("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getMutualFriends).toHaveBeenCalledTimes(3);
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      false,
    );
  });

  it("refreshes the profile on a private-account answer but still retries it", async () => {
    jest
      .mocked(getMutualFriends)
      .mockRejectedValue(axiosError(403, { code: "PRIVATE_ACCOUNT" }));
    const queryClient = createClient();

    const { result } = await renderHookWithProviders(
      () => useMutualFriends("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getMutualFriends).toHaveBeenCalledTimes(3);
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      true,
    );
  });

  it("recovers when a retry succeeds", async () => {
    const mutual = [makeUser({ id: 4 })];
    jest
      .mocked(getMutualFriends)
      .mockRejectedValueOnce(axiosError(503))
      .mockResolvedValueOnce(axiosResponse(mutual));

    const { result } = await renderHookWithProviders(
      () => useMutualFriends("anna"),
      {
        queryClient: createClient(),
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mutual);
    expect(getMutualFriends).toHaveBeenCalledTimes(2);
  });
});
