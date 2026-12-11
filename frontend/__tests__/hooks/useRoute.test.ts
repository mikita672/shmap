import { waitFor } from "@testing-library/react-native";

import { routeQueryOptions, useRoute } from "@/hooks/useRoute";
import { getRoute } from "@/lib/api/routes";
import {
  axiosError,
  axiosResponse,
  makeRoute,
  networkError,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/routes");

describe("useRoute", () => {
  it("loads the route under ['routes', routeId]", async () => {
    const route = makeRoute({ id: 300 });
    jest.mocked(getRoute).mockResolvedValue(axiosResponse(route));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useRoute(300),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getRoute).toHaveBeenCalledWith(300);
    expect(result.current.data).toEqual(route);
    expect(queryClient.getQueryData(["routes", 300])).toEqual(route);
  });

  it("does not retry when the route was deleted", async () => {
    jest
      .mocked(getRoute)
      .mockRejectedValue(axiosError(404, { code: "ROUTE_NOT_FOUND" }));

    const { result } = await renderHookWithProviders(() => useRoute(300));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getRoute).toHaveBeenCalledTimes(1);
  });
});

describe("routeQueryOptions retry policy", () => {
  const retry = routeQueryOptions(1).retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it.each([
    { failureCount: 0, error: networkError(), expected: true },
    { failureCount: 1, error: axiosError(500), expected: true },
    { failureCount: 2, error: axiosError(500), expected: false },
    {
      failureCount: 0,
      error: axiosError(404, { code: "ROUTE_NOT_FOUND" }),
      expected: false,
    },
  ])(
    "retries=$expected after $failureCount failures",
    ({ failureCount, error, expected }) => {
      expect(retry(failureCount, error)).toBe(expected);
    },
  );
});
