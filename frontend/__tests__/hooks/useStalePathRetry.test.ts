import { act, waitFor } from "@testing-library/react-native";
import { useMutation } from "@tanstack/react-query";

import { routeEditMutationKey } from "@/hooks/useRouteMutations";
import { useStalePathRetry } from "@/hooks/useStalePathRetry";
import type { RouteResponse } from "@/lib/types/api";
import { makeEmptyPath, makeReadyPath, makeRoute } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

const NOW = new Date("2026-03-01T12:00:00Z");

function secondsAgo(seconds: number) {
  return new Date(NOW.getTime() - seconds * 1000).toISOString();
}

function pendingRoute(
  updatedSecondsAgo: number,
  overrides: Partial<RouteResponse> = {},
) {
  return makeRoute({
    id: 300,
    path: makeEmptyPath("PENDING"),
    updatedAt: secondsAgo(updatedSecondsAgo),
    ...overrides,
  });
}

type Props = { route: RouteResponse | undefined; retry: () => void };

async function renderRetry(initialProps: Props) {
  return renderHookWithProviders(
    ({ route, retry }: Props) => useStalePathRetry(route, retry),
    {
      initialProps,
    },
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useStalePathRetry", () => {
  it("asks for the path again once it has been pending for 30 s since the last update", async () => {
    const retry = jest.fn();
    await renderRetry({ route: pendingRoute(10), retry });

    await act(() => jest.advanceTimersByTime(19_999));
    expect(retry).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(1));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("retries at once when the path is already stale", async () => {
    const retry = jest.fn();
    await renderRetry({ route: pendingRoute(120), retry });

    await act(() => jest.advanceTimersByTime(0));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("retries only once for the same update", async () => {
    const retry = jest.fn();
    const route = pendingRoute(120);
    const { rerender } = await renderRetry({ route, retry });
    await act(() => jest.advanceTimersByTime(0));

    await rerender({ route: { ...route }, retry });
    await act(() => jest.advanceTimersByTime(60_000));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("waits again after the route was updated", async () => {
    const retry = jest.fn();
    const { rerender } = await renderRetry({ route: pendingRoute(120), retry });
    await act(() => jest.advanceTimersByTime(0));

    await rerender({ route: pendingRoute(0), retry });
    await act(() => jest.advanceTimersByTime(29_999));
    expect(retry).toHaveBeenCalledTimes(1);

    await act(() => jest.advanceTimersByTime(1));
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it("calls the latest retry callback", async () => {
    const first = jest.fn();
    const second = jest.fn();
    const route = pendingRoute(10);
    const { rerender } = await renderRetry({ route, retry: first });

    await rerender({ route, retry: second });
    await act(() => jest.advanceTimersByTime(20_000));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: "no route", route: undefined },
    {
      name: "a ready path",
      route: makeRoute({ path: makeReadyPath(), updatedAt: secondsAgo(120) }),
    },
    {
      name: "no path",
      route: makeRoute({
        path: makeEmptyPath("NONE"),
        updatedAt: secondsAgo(120),
      }),
    },
    { name: "no update time", route: pendingRoute(0, { updatedAt: "" }) },
  ])("does nothing for $name", async ({ route }) => {
    const retry = jest.fn();
    await renderRetry({ route, retry });

    await act(() => jest.advanceTimersByTime(120_000));

    expect(retry).not.toHaveBeenCalled();
  });

  it("does not retry while the user's own edits are still being saved", async () => {
    const retry = jest.fn();
    let finishEdit!: () => void;
    const { result, rerender } = await renderHookWithProviders(
      ({ route }: { route: RouteResponse }) => {
        const edit = useMutation({
          mutationKey: routeEditMutationKey(300),
          mutationFn: () =>
            new Promise<void>((resolve) => {
              finishEdit = resolve;
            }),
        });
        useStalePathRetry(route, retry);
        return edit;
      },
      {
        initialProps: { route: makeRoute({ id: 300, path: makeReadyPath() }) },
      },
    );

    await act(() => {
      result.current.mutate();
    });
    await act(() => jest.advanceTimersByTime(0));
    await rerender({ route: pendingRoute(120) });
    await act(() => jest.advanceTimersByTime(60_000));
    expect(retry).not.toHaveBeenCalled();

    await act(async () => {
      finishEdit();
    });
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
  });

  it("does not retry again when its own retry request settles without a newer update", async () => {
    const route = pendingRoute(120);
    let finish!: () => void;
    const requestPath = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = await renderHookWithProviders(() => {
      // Like useRetryPath, the retry request is itself a route edit.
      const retryPath = useMutation({
        mutationKey: routeEditMutationKey(300),
        mutationFn: requestPath,
      });
      useStalePathRetry(route, () => retryPath.mutate());
      return retryPath;
    });

    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => {
      finish();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(() => jest.advanceTimersByTime(120_000));

    expect(requestPath).toHaveBeenCalledTimes(1);
  });

  it("cancels the pending retry on unmount", async () => {
    const retry = jest.fn();
    const { unmount } = await renderRetry({ route: pendingRoute(10), retry });

    await unmount();
    await act(() => jest.advanceTimersByTime(60_000));

    expect(retry).not.toHaveBeenCalled();
  });
});
