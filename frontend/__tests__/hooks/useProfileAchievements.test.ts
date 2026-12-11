import { waitFor } from "@testing-library/react-native";

import {
  profileAchievementsQueryOptions,
  useProfileAchievements,
} from "@/hooks/useProfileAchievements";
import { getProfileAchievements } from "@/lib/api/profiles";
import {
  axiosError,
  axiosResponse,
  makeAchievement,
  makePublicProfile,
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
  return queryClient;
}

describe("useProfileAchievements", () => {
  it("loads the achievements into the ['profiles', username, 'achievements'] query", async () => {
    const achievements = [
      makeAchievement(),
      makeAchievement({ achievement: "ROUTES_10", level: 2, threshold: 10 }),
    ];
    jest
      .mocked(getProfileAchievements)
      .mockResolvedValue(axiosResponse(achievements));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useProfileAchievements("anna"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getProfileAchievements).toHaveBeenCalledWith("anna");
    expect(result.current.data).toEqual(achievements);
    expect(profileAchievementsQueryOptions("anna").queryKey).toEqual([
      "profiles",
      "anna",
      "achievements",
    ]);
    expect(
      queryClient.getQueryData(["profiles", "anna", "achievements"]),
    ).toEqual(achievements);
  });

  it.each<[string, string, boolean]>([
    ["disabled", "anna", false],
    ["given no username", "", true],
  ])("does not fetch when %s", async (_, username, enabled) => {
    const { result } = await renderHookWithProviders(() =>
      useProfileAchievements(username, enabled),
    );
    await flushPromises();

    expect(result.current.fetchStatus).toBe("idle");
    expect(getProfileAchievements).not.toHaveBeenCalled();
  });

  it.each(["PRIVATE_ACCOUNT", "USER_NOT_FOUND"])(
    "gives up at once on %s",
    async (code) => {
      const error = axiosError(code === "USER_NOT_FOUND" ? 404 : 403, { code });
      jest.mocked(getProfileAchievements).mockRejectedValue(error);

      const { result } = await renderHookWithProviders(
        () => useProfileAchievements("anna"),
        {
          queryClient: createClient(),
        },
      );

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBe(error);
      expect(getProfileAchievements).toHaveBeenCalledTimes(1);
    },
  );

  it("retries other errors twice before failing", async () => {
    const error = axiosError(500);
    jest.mocked(getProfileAchievements).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(
      () => useProfileAchievements("anna"),
      {
        queryClient: createClient(),
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getProfileAchievements).toHaveBeenCalledTimes(3);
  });

  it("does not mark the profile as outdated when it fails", async () => {
    jest
      .mocked(getProfileAchievements)
      .mockRejectedValue(axiosError(403, { code: "PRIVATE_ACCOUNT" }));
    const queryClient = createClient();
    queryClient.setQueryData(["profiles", "anna"], makePublicProfile());

    const { result } = await renderHookWithProviders(
      () => useProfileAchievements("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      false,
    );
  });
});
