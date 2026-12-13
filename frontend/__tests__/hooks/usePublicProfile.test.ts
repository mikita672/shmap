import { waitFor } from "@testing-library/react-native";

import { profileAchievementsQueryOptions } from "@/hooks/useProfileAchievements";
import { profileFriendsQueryOptions } from "@/hooks/useProfileFriends";
import {
  markProfilesStale,
  pickNewestAnswers,
  publicProfileQueryOptions,
  refreshProfileOnError,
  usePublicProfile,
  useRefetchInvalidatedProfile,
} from "@/hooks/usePublicProfile";
import {
  getProfileAchievements,
  getProfileFriends,
  getPublicProfile,
} from "@/lib/api/profiles";
import {
  axiosError,
  axiosResponse,
  makeAchievement,
  makePublicProfile,
  makeUser,
  networkError,
} from "@/test/fixtures";
import {
  createTestQueryClient,
  flushPromises,
  renderHookWithProviders,
} from "@/test/utils";

import { refocus } from "./focus.helpers";

jest.mock("@/lib/api/profiles");
jest.mock(
  "expo-router",
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("./focus.helpers").expoRouterWithRefocus,
);

const anna = makePublicProfile({ user: makeUser({ username: "anna" }) });

describe("usePublicProfile", () => {
  it("loads the profile into the ['profiles', username] query", async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(anna));

    const { result, queryClient } = await renderHookWithProviders(() =>
      usePublicProfile("anna"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getPublicProfile).toHaveBeenCalledWith("anna");
    expect(result.current.data).toEqual(anna);
    expect(queryClient.getQueryData(["profiles", "anna"])).toEqual(anna);
  });

  it("returns null instead of an error when the user does not exist (or blocked you)", async () => {
    jest
      .mocked(getPublicProfile)
      .mockRejectedValue(
        axiosError(404, { code: "USER_NOT_FOUND", message: "User not found" }),
      );

    const { result } = await renderHookWithProviders(() =>
      usePublicProfile("ghost"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it.each([
    ["a server error", axiosError(500, { message: "Boom" })],
    ["a private account", axiosError(403, { code: "PRIVATE_ACCOUNT" })],
    ["no connection", networkError()],
  ])("fails on %s", async (_, error) => {
    jest.mocked(getPublicProfile).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      usePublicProfile("anna"),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });

  it("does not fetch without a username", async () => {
    const { result } = await renderHookWithProviders(() =>
      usePublicProfile(""),
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.isPending).toBe(true);
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("keeps a loaded profile fresh for a while, so a second screen does not refetch it", async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(anna));
    const queryClient = createTestQueryClient();
    const first = await renderHookWithProviders(
      () => usePublicProfile("anna"),
      {
        queryClient,
      },
    );
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

    const second = await renderHookWithProviders(
      () => usePublicProfile("anna"),
      {
        queryClient,
      },
    );

    expect(second.result.current.data).toEqual(anna);
    expect(second.result.current.isFetching).toBe(false);
    expect(getPublicProfile).toHaveBeenCalledTimes(1);
  });

  it("treats a missing profile (null) as stale, so the next screen asks again", async () => {
    jest
      .mocked(getPublicProfile)
      .mockRejectedValueOnce(axiosError(404, { code: "USER_NOT_FOUND" }))
      .mockResolvedValueOnce(axiosResponse(anna));
    const queryClient = createTestQueryClient();
    const first = await renderHookWithProviders(
      () => usePublicProfile("anna"),
      {
        queryClient,
      },
    );
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    expect(first.result.current.data).toBeNull();

    const second = await renderHookWithProviders(
      () => usePublicProfile("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(second.result.current.data).toEqual(anna));
    expect(getPublicProfile).toHaveBeenCalledTimes(2);
  });
});

describe("refreshProfileOnError", () => {
  function seededClient() {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["profiles", "anna"], anna);
    queryClient.setQueryData(["profiles", "anna", "friends"], []);
    return queryClient;
  }

  it.each(["USER_NOT_FOUND", "PRIVATE_ACCOUNT", "FRIENDS_LIST_HIDDEN"])(
    "marks only the profile itself as outdated after %s",
    (code) => {
      const queryClient = seededClient();
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      refreshProfileOnError(queryClient, "anna", axiosError(403, { code }));

      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["profiles", "anna"],
        exact: true,
      });
      expect(
        queryClient.getQueryState(["profiles", "anna"])?.isInvalidated,
      ).toBe(true);
      expect(
        queryClient.getQueryState(["profiles", "anna", "friends"])
          ?.isInvalidated,
      ).toBe(false);
    },
  );

  it.each([
    ["a server error", axiosError(500)],
    ["an unrelated API code", axiosError(403, { code: "NOT_FRIENDS" })],
    ["no connection", networkError()],
  ])("leaves the profile alone after %s", (_, error) => {
    const queryClient = seededClient();
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    refreshProfileOnError(queryClient, "anna", error);

    expect(invalidate).not.toHaveBeenCalled();
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      false,
    );
  });
});

describe("pickNewestAnswers", () => {
  const listError = axiosError(403, { code: "PRIVATE_ACCOUNT" });

  it("uses the profile when it is at least as new as the list", () => {
    expect(
      pickNewestAnswers(
        { data: anna, dataUpdatedAt: 200 },
        { dataUpdatedAt: 200, error: null, errorUpdatedAt: 0 },
      ),
    ).toEqual({ profile: anna, listError: null });
  });

  it("hides a profile that is older than the list, until the profile catches up", () => {
    expect(
      pickNewestAnswers(
        { data: anna, dataUpdatedAt: 100 },
        { dataUpdatedAt: 200, error: null, errorUpdatedAt: 0 },
      ).profile,
    ).toBeUndefined();
  });

  it("keeps a null (missing) profile when it is the newest answer", () => {
    expect(
      pickNewestAnswers(
        { data: null, dataUpdatedAt: 300 },
        { dataUpdatedAt: 200, error: null, errorUpdatedAt: 0 },
      ).profile,
    ).toBeNull();
  });

  it("reports a list error that is at least as new as the profile", () => {
    expect(
      pickNewestAnswers(
        { data: anna, dataUpdatedAt: 100 },
        { dataUpdatedAt: 0, error: listError, errorUpdatedAt: 100 },
      ),
    ).toEqual({ profile: anna, listError });
  });

  it("drops a list error that is older than the profile", () => {
    expect(
      pickNewestAnswers(
        { data: anna, dataUpdatedAt: 300 },
        { dataUpdatedAt: 0, error: listError, errorUpdatedAt: 200 },
      ).listError,
    ).toBeNull();
  });
});

describe("markProfilesStale", () => {
  it("marks every profile query as outdated without refetching any of them", async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(anna));
    const { result, queryClient } = await renderHookWithProviders(() =>
      usePublicProfile("anna"),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    queryClient.setQueryData(["profiles", "ola", "friends"], []);
    queryClient.setQueryData(["friends"], []);
    expect(result.current.isFetching).toBe(false);

    await markProfilesStale(queryClient);

    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      true,
    );
    expect(
      queryClient.getQueryState(["profiles", "ola", "friends"])?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryState(["friends"])?.isInvalidated).toBe(false);
    expect(result.current.isFetching).toBe(false);
    expect(getPublicProfile).toHaveBeenCalledTimes(1);
  });
});

describe("useRefetchInvalidatedProfile", () => {
  const achievements = [makeAchievement()];

  async function seededClient() {
    jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(anna));
    jest
      .mocked(getProfileAchievements)
      .mockResolvedValue(axiosResponse(achievements));
    jest
      .mocked(getProfileFriends)
      .mockResolvedValue(axiosResponse([makeUser({ id: 5 })]));
    const queryClient = createTestQueryClient();
    await queryClient.prefetchQuery(publicProfileQueryOptions("anna"));
    await queryClient.prefetchQuery(profileAchievementsQueryOptions("anna"));
    await queryClient.prefetchQuery(profileFriendsQueryOptions("anna"));
    jest.clearAllMocks();
    return queryClient;
  }

  it("does nothing on the first focus", async () => {
    const queryClient = await seededClient();
    await markProfilesStale(queryClient);

    await renderHookWithProviders(() => useRefetchInvalidatedProfile("anna"), {
      queryClient,
    });
    await flushPromises();

    expect(getPublicProfile).not.toHaveBeenCalled();
    expect(getProfileAchievements).not.toHaveBeenCalled();
  });

  it("refetches the outdated profile and achievements when the screen is focused again", async () => {
    const queryClient = await seededClient();
    await renderHookWithProviders(() => useRefetchInvalidatedProfile("anna"), {
      queryClient,
    });
    await markProfilesStale(queryClient);

    await refocus();

    await waitFor(() => expect(getPublicProfile).toHaveBeenCalledTimes(1));
    expect(getPublicProfile).toHaveBeenCalledWith("anna");
    expect(getProfileAchievements).toHaveBeenCalledTimes(1);
    expect(getProfileFriends).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        queryClient.getQueryState(["profiles", "anna"])?.isInvalidated,
      ).toBe(false),
    );
  });

  it("leaves fresh queries alone on refocus", async () => {
    const queryClient = await seededClient();
    await renderHookWithProviders(() => useRefetchInvalidatedProfile("anna"), {
      queryClient,
    });

    await refocus();
    await flushPromises();

    expect(getPublicProfile).not.toHaveBeenCalled();
    expect(getProfileAchievements).not.toHaveBeenCalled();
  });

  it("refetches only the outdated one of the two", async () => {
    const queryClient = await seededClient();
    await renderHookWithProviders(() => useRefetchInvalidatedProfile("anna"), {
      queryClient,
    });
    await queryClient.invalidateQueries({
      queryKey: ["profiles", "anna", "achievements"],
      refetchType: "none",
    });

    await refocus();

    await waitFor(() =>
      expect(getProfileAchievements).toHaveBeenCalledTimes(1),
    );
    expect(getPublicProfile).not.toHaveBeenCalled();
  });
});
