import { waitFor } from "@testing-library/react-native";

import {
  profileFriendsQueryOptions,
  useProfileFriends,
} from "@/hooks/useProfileFriends";
import { getProfileFriends } from "@/lib/api/profiles";
import {
  axiosError,
  axiosResponse,
  makePublicProfile,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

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

describe("useProfileFriends", () => {
  it("loads the friends into the ['profiles', username, 'friends'] query", async () => {
    const friends = [makeUser({ id: 4 }), makeUser({ id: 5 })];
    jest.mocked(getProfileFriends).mockResolvedValue(axiosResponse(friends));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useProfileFriends("anna"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getProfileFriends).toHaveBeenCalledWith("anna");
    expect(result.current.data).toEqual(friends);
    expect(profileFriendsQueryOptions("anna").queryKey).toEqual([
      "profiles",
      "anna",
      "friends",
    ]);
    expect(queryClient.getQueryData(["profiles", "anna", "friends"])).toEqual(
      friends,
    );
  });

  it.each(["PRIVATE_ACCOUNT", "FRIENDS_LIST_HIDDEN", "USER_NOT_FOUND"])(
    "gives up at once on %s and refreshes the profile",
    async (code) => {
      const error = axiosError(code === "USER_NOT_FOUND" ? 404 : 403, { code });
      jest.mocked(getProfileFriends).mockRejectedValue(error);
      const queryClient = createClient();

      const { result } = await renderHookWithProviders(
        () => useProfileFriends("anna"),
        {
          queryClient,
        },
      );

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBe(error);
      expect(getProfileFriends).toHaveBeenCalledTimes(1);
      expect(
        queryClient.getQueryState(["profiles", "anna"])?.isInvalidated,
      ).toBe(true);
    },
  );

  it("retries other errors twice before failing, without touching the profile", async () => {
    const error = axiosError(500);
    jest.mocked(getProfileFriends).mockRejectedValue(error);
    const queryClient = createClient();

    const { result } = await renderHookWithProviders(
      () => useProfileFriends("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getProfileFriends).toHaveBeenCalledTimes(3);
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      false,
    );
  });
});
