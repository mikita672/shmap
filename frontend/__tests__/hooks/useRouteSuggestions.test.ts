import { act, waitFor } from "@testing-library/react-native";

import {
  routeSuggestionsQueryOptions,
  useRouteSuggestions,
  useSuggestPlaces,
  useSuggestStatus,
} from "@/hooks/useRouteSuggestions";
import { getRouteSuggestions, suggestRoutePlaces } from "@/lib/api/routes";
import type { RouteSuggestionsResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeUser,
  networkError,
} from "@/test/fixtures";
import {
  createTestQueryClient,
  flushPromises,
  renderHookWithProviders,
} from "@/test/utils";

jest.mock("@/lib/api/routes");

function suggestions(note: string | null = null): RouteSuggestionsResponse {
  return {
    suggestedBy: makeUser(),
    suggestedAt: "2026-01-15T10:00:00Z",
    note,
    model: "test-model",
    suggestions: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useRouteSuggestions", () => {
  it("loads the saved suggestions for the route", async () => {
    const saved = suggestions("museums");
    jest.mocked(getRouteSuggestions).mockResolvedValue(axiosResponse(saved));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useRouteSuggestions(300),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getRouteSuggestions).toHaveBeenCalledWith(300);
    expect(result.current.data).toEqual(saved);
    expect(queryClient.getQueryData(["routes", 300, "suggestions"])).toEqual(
      saved,
    );
  });

  it("returns null when nobody asked for suggestions yet", async () => {
    jest
      .mocked(getRouteSuggestions)
      .mockRejectedValue(
        axiosError(404, { code: "ROUTE_SUGGESTIONS_NOT_FOUND" }),
      );

    const { result } = await renderHookWithProviders(() =>
      useRouteSuggestions(300),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("fails without retrying when the route is gone", async () => {
    const error = axiosError(404, { code: "ROUTE_NOT_FOUND" });
    jest.mocked(getRouteSuggestions).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      useRouteSuggestions(300),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getRouteSuggestions).toHaveBeenCalledTimes(1);
  });

  it("does not load while disabled", async () => {
    const { result } = await renderHookWithProviders(() =>
      useRouteSuggestions(300, false),
    );

    await flushPromises();
    expect(result.current.fetchStatus).toBe("idle");
    expect(getRouteSuggestions).not.toHaveBeenCalled();
  });

  describe("retry policy", () => {
    const retry = routeSuggestionsQueryOptions(1).retry as (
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
});

describe("useSuggestPlaces + useSuggestStatus", () => {
  function useSuggest(routeId: number) {
    return {
      suggest: useSuggestPlaces(routeId),
      status: useSuggestStatus(routeId),
    };
  }

  it("is idle before anyone asks", async () => {
    const { result } = await renderHookWithProviders(() =>
      useSuggestStatus(300),
    );

    expect(result.current).toEqual({ isAsking: false, error: null });
  });

  it("asks for suggestions, reports asking, then stores the answer", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<RouteSuggestionsResponse>>>();
    jest.mocked(suggestRoutePlaces).mockReturnValue(request.promise);
    const answer = suggestions("coffee");

    const { result, queryClient } = await renderHookWithProviders(() =>
      useSuggest(300),
    );

    await act(() => {
      result.current.suggest.mutate({ note: "coffee" });
    });
    expect(suggestRoutePlaces).toHaveBeenCalledWith(300, { note: "coffee" });
    await waitFor(() => expect(result.current.status.isAsking).toBe(true));

    await act(async () => {
      request.resolve(axiosResponse(answer));
    });

    await waitFor(() =>
      expect(result.current.status).toEqual({ isAsking: false, error: null }),
    );
    expect(queryClient.getQueryData(["routes", 300, "suggestions"])).toEqual(
      answer,
    );
  });

  it("reports the error of the latest attempt only", async () => {
    const error = axiosError(429, { code: "TOO_MANY_REQUESTS" });
    jest
      .mocked(suggestRoutePlaces)
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(axiosResponse(suggestions()));
    const { result } = await renderHookWithProviders(() => useSuggest(300));

    await act(() => {
      result.current.suggest.mutate({});
    });
    await waitFor(() => expect(result.current.status.error).toBe(error));
    expect(result.current.status.isAsking).toBe(false);

    await act(() => {
      result.current.suggest.mutate({});
    });
    await waitFor(() => expect(result.current.status.error).toBeNull());
  });

  it("shows the asking state on another screen of the same route only", async () => {
    const queryClient = createTestQueryClient();
    jest.mocked(suggestRoutePlaces).mockReturnValue(new Promise(() => {}));
    const asker = await renderHookWithProviders(() => useSuggestPlaces(300), {
      queryClient,
    });
    const sameRoute = await renderHookWithProviders(
      () => useSuggestStatus(300),
      { queryClient },
    );
    const otherRoute = await renderHookWithProviders(
      () => useSuggestStatus(301),
      { queryClient },
    );

    await act(() => {
      asker.result.current.mutate({});
    });

    await waitFor(() => expect(sameRoute.result.current.isAsking).toBe(true));
    expect(otherRoute.result.current.isAsking).toBe(false);
  });
});
