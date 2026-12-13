import { act, waitFor } from "@testing-library/react-native";

import {
  profileRoutesQueryOptions,
  useProfileRoutes,
} from "@/hooks/useProfileRoutes";
import { getProfileRoutes } from "@/lib/api/profiles";
import {
  axiosError,
  axiosResponse,
  makeFeedRoute,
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
  queryClient.setQueryData(["profiles", "anna"], makePublicProfile());
  return queryClient;
}

const firstPage = {
  routes: [makeFeedRoute({ id: 1 }), makeFeedRoute({ id: 2 })],
  nextCursor: "c2",
};
const lastPage = { routes: [makeFeedRoute({ id: 3 })], nextCursor: null };

describe("useProfileRoutes", () => {
  it("loads the first page without a cursor", async () => {
    jest.mocked(getProfileRoutes).mockResolvedValue(axiosResponse(firstPage));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useProfileRoutes("anna"),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getProfileRoutes).toHaveBeenCalledWith("anna", null);
    expect(result.current.data?.pages).toEqual([firstPage]);
    expect(result.current.hasNextPage).toBe(true);
    expect(profileRoutesQueryOptions("anna").queryKey).toEqual([
      "profiles",
      "anna",
      "routes",
    ]);
    expect(queryClient.getQueryData(["profiles", "anna", "routes"])).toEqual({
      pages: [firstPage],
      pageParams: [null],
    });
  });

  it("loads the next page with the cursor of the last one and stops at the end", async () => {
    jest
      .mocked(getProfileRoutes)
      .mockResolvedValueOnce(axiosResponse(firstPage))
      .mockResolvedValueOnce(axiosResponse(lastPage));
    const { result } = await renderHookWithProviders(() =>
      useProfileRoutes("anna"),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    // React Query re-renders only for result fields read before a change.
    expect(result.current.data?.pages).toEqual([firstPage]);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });

    expect(getProfileRoutes).toHaveBeenLastCalledWith("anna", "c2");
    await waitFor(() =>
      expect(result.current.data?.pages).toEqual([firstPage, lastPage]),
    );
    expect(result.current.hasNextPage).toBe(false);
  });

  it("does not fetch without a username", async () => {
    const { result } = await renderHookWithProviders(() =>
      useProfileRoutes(""),
    );
    await flushPromises();

    expect(result.current.fetchStatus).toBe("idle");
    expect(getProfileRoutes).not.toHaveBeenCalled();
  });

  it("keeps loaded routes fresh for a minute, so a second screen does not refetch them", async () => {
    jest.mocked(getProfileRoutes).mockResolvedValue(axiosResponse(lastPage));
    const queryClient = createTestQueryClient();
    const first = await renderHookWithProviders(
      () => useProfileRoutes("anna"),
      { queryClient },
    );
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

    const second = await renderHookWithProviders(
      () => useProfileRoutes("anna"),
      {
        queryClient,
      },
    );
    await flushPromises();

    expect(second.result.current.data?.pages).toEqual([lastPage]);
    expect(getProfileRoutes).toHaveBeenCalledTimes(1);
  });

  it.each(["PRIVATE_ACCOUNT", "USER_NOT_FOUND"])(
    "gives up at once on %s and refreshes the profile",
    async (code) => {
      const error = axiosError(code === "USER_NOT_FOUND" ? 404 : 403, { code });
      jest.mocked(getProfileRoutes).mockRejectedValue(error);
      const queryClient = createClient();

      const { result } = await renderHookWithProviders(
        () => useProfileRoutes("anna"),
        {
          queryClient,
        },
      );

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBe(error);
      expect(getProfileRoutes).toHaveBeenCalledTimes(1);
      expect(
        queryClient.getQueryState(["profiles", "anna"])?.isInvalidated,
      ).toBe(true);
    },
  );

  it("retries other errors twice before failing, without touching the profile", async () => {
    const error = axiosError(500);
    jest.mocked(getProfileRoutes).mockRejectedValue(error);
    const queryClient = createClient();

    const { result } = await renderHookWithProviders(
      () => useProfileRoutes("anna"),
      {
        queryClient,
      },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getProfileRoutes).toHaveBeenCalledTimes(3);
    expect(queryClient.getQueryState(["profiles", "anna"])?.isInvalidated).toBe(
      false,
    );
  });
});
