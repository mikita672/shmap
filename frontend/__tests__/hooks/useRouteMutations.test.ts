import { act, waitFor } from "@testing-library/react-native";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { toast } from "sonner-native";

import {
  routeEditMutationKey,
  useAddStop,
  useCompleteRoute,
  useCreateRoute,
  useCreateRouteWithPlace,
  useDeleteRoute,
  useRemoveStop,
  useRenameRoute,
  useReopenRoute,
  useReorderStops,
  useRetryPath,
  useSetInterests,
  useSetTravelMode,
} from "@/hooks/useRouteMutations";
import {
  addRouteStop,
  completeRoute,
  createRoute,
  deleteRoute,
  removeRouteStop,
  reopenRoute,
  reorderRouteStops,
  retryRoutePath,
  setRouteInterests,
  updateRoute,
} from "@/lib/api/routes";
import {
  clearRouteProgress,
  getRouteProgress,
  saveRouteProgress,
} from "@/lib/storage/route-progress";
import type { RouteResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeEmptyPath,
  makeFeedRoute,
  makePlace,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
  makeRouteSummary,
  networkError,
} from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";
import { makeCompletion } from "../components/routes/routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));

let uuid = 0;
beforeEach(() => {
  uuid = 0;
  jest.mocked(Crypto.randomUUID).mockImplementation(() => `client-${++uuid}`);
});

const ROUTE_ID = 300;
const CHAT_ID = 50;
const ROUTE_KEY = ["routes", ROUTE_ID];
const CHAT_ROUTES_KEY = ["chats", CHAT_ID, "routes"];
const PLACE = makePlace();

const STOPS = [
  makeRouteStop({ id: 1 }),
  makeRouteStop({ id: 2 }),
  makeRouteStop({ id: 3 }),
];

function cachedRoute(overrides: Partial<RouteResponse> = {}) {
  return makeRoute({
    id: ROUTE_ID,
    chatId: CHAT_ID,
    path: makeReadyPath(),
    stops: STOPS,
    ...overrides,
  });
}

/** A client holding the route, the chat's route list, the feed and a profile. */
function seededClient(route: RouteResponse | null = cachedRoute()) {
  const queryClient = createTestQueryClient();
  if (route) queryClient.setQueryData(ROUTE_KEY, route);
  queryClient.setQueryData(["routes", ROUTE_ID, "suggestions"], null);
  queryClient.setQueryData(CHAT_ROUTES_KEY, [
    makeRouteSummary({ id: ROUTE_ID }),
  ]);
  queryClient.setQueryData(["feed"], {
    pages: [{ routes: [makeFeedRoute()], nextCursor: null }],
    pageParams: [null],
  });
  queryClient.setQueryData(["profiles", "anna", "routes"], { routes: [] });
  return queryClient;
}

function routeIn(queryClient: QueryClient) {
  return queryClient.getQueryData<RouteResponse>(ROUTE_KEY);
}

function isInvalidated(queryClient: QueryClient, key: unknown[]) {
  return queryClient.getQueryState(key)?.isInvalidated ?? false;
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

/** Runs a mutation, then lets React Query deliver its batched observer updates in act. */
async function run(mutation: () => Promise<unknown>) {
  await act(mutation);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

type RouteReply = ReturnType<typeof axiosResponse<RouteResponse>>;

describe("routeEditMutationKey", () => {
  it("groups every edit of one route under the route's key", () => {
    expect(routeEditMutationKey(7)).toEqual(["routes", 7, "edit"]);
  });
});

describe("useCreateRoute", () => {
  it("caches the new route and refreshes the chat's routes", async () => {
    const created = cachedRoute({ id: 301, stops: [] });
    jest.mocked(createRoute).mockResolvedValue(axiosResponse(created));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useCreateRoute(CHAT_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync({ name: "Evening walk" }));

    expect(createRoute).toHaveBeenCalledWith(CHAT_ID, {
      name: "Evening walk",
      clientId: "client-1",
    });
    expect(queryClient.getQueryData(["routes", 301])).toEqual(created);
    expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
  });

  it.each([
    {
      error: axiosError(400, { message: "Name is too long" }),
      toastText: "Name is too long",
    },
    { error: new Error(""), toastText: "Couldn't create the route" },
  ])("shows $toastText when creating fails", async ({ error, toastText }) => {
    jest.mocked(createRoute).mockRejectedValue(error);
    const { result } = await renderHookWithProviders(() =>
      useCreateRoute(CHAT_ID),
    );

    await run(() => result.current.mutateAsync({ name: "x" }).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith(toastText);
  });
});

describe("useCreateRouteWithPlace", () => {
  it("creates the route, adds the place and caches the route with it", async () => {
    const created = cachedRoute({ id: 301, stops: [] });
    const withPlace = { ...created, stops: [makeRouteStop({ place: PLACE })] };
    jest.mocked(createRoute).mockResolvedValue(axiosResponse(created));
    jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(withPlace));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useCreateRouteWithPlace(CHAT_ID),
      {
        queryClient,
      },
    );

    let outcome:
      Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
    await run(async () => {
      outcome = await result.current.mutateAsync({
        route: { name: "Trip" },
        place: PLACE,
      });
    });

    expect(createRoute).toHaveBeenCalledWith(CHAT_ID, {
      name: "Trip",
      clientId: "client-1",
    });
    expect(addRouteStop).toHaveBeenCalledWith(301, PLACE, "client-2");
    expect(outcome).toEqual({ route: withPlace, outcome: { status: "added" } });
    expect(queryClient.getQueryData(["routes", 301])).toEqual(withPlace);
    expect(isInvalidated(queryClient, ["routes", 301])).toBe(false);
    expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
  });

  it.each([
    {
      name: "the server rejected the place",
      error: axiosError(409, { code: "ROUTE_FULL" }),
      expected: (error: unknown) => ({ status: "rejected", error }),
    },
    {
      name: "the answer was lost",
      error: networkError(),
      expected: () => ({ status: "unknown" }),
    },
    {
      name: "something other than the request failed",
      error: new Error("boom"),
      expected: () => ({ status: "unknown" }),
    },
  ])(
    "keeps the created route and reloads it when $name",
    async ({ error, expected }) => {
      const created = cachedRoute({ id: 301, stops: [] });
      jest.mocked(createRoute).mockResolvedValue(axiosResponse(created));
      jest.mocked(addRouteStop).mockRejectedValue(error);
      const queryClient = seededClient();
      queryClient.setQueryData(["routes", 301], created);
      const { result } = await renderHookWithProviders(
        () => useCreateRouteWithPlace(CHAT_ID),
        {
          queryClient,
        },
      );

      let outcome:
        Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
      await run(async () => {
        outcome = await result.current.mutateAsync({
          route: { name: "Trip" },
          place: PLACE,
        });
      });

      expect(outcome).toEqual({ route: created, outcome: expected(error) });
      expect(isInvalidated(queryClient, ["routes", 301])).toBe(true);
      expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
      expect(toast.error).not.toHaveBeenCalled();
    },
  );

  it("shows an error when the route itself cannot be created", async () => {
    jest.mocked(createRoute).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() =>
      useCreateRouteWithPlace(CHAT_ID),
    );

    await run(() =>
      result.current
        .mutateAsync({ route: { name: "Trip" }, place: PLACE })
        .catch(() => {}),
    );

    expect(addRouteStop).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Couldn't create the route");
  });
});

describe("optimistic route edits", () => {
  const cases = [
    {
      name: "useSetTravelMode",
      useEdit: () => useSetTravelMode(ROUTE_ID),
      variables: "DRIVING",
      api: updateRoute,
      apiArgs: [ROUTE_ID, { travelMode: "DRIVING" }],
      optimistic: (route: RouteResponse) =>
        expect(route).toEqual(
          expect.objectContaining({
            travelMode: "DRIVING",
            path: makeEmptyPath("PENDING"),
          }),
        ),
      fallback: "Couldn't change the travel mode",
    },
    {
      name: "useRetryPath",
      useEdit: () => useRetryPath(ROUTE_ID),
      variables: undefined,
      api: retryRoutePath,
      apiArgs: [ROUTE_ID],
      optimistic: (route: RouteResponse) =>
        expect(route).toEqual(
          expect.objectContaining({
            path: makeEmptyPath("PENDING"),
            stops: STOPS,
          }),
        ),
      fallback: "Couldn't load the path",
    },
    {
      name: "useRemoveStop",
      useEdit: () => useRemoveStop(ROUTE_ID),
      variables: 2,
      api: removeRouteStop,
      apiArgs: [ROUTE_ID, 2],
      optimistic: (route: RouteResponse) => {
        expect(route.stops.map((stop) => stop.id)).toEqual([1, 3]);
        expect(route.path).toEqual(makeEmptyPath("PENDING"));
      },
      fallback: "Couldn't remove the place",
    },
    {
      name: "useReorderStops",
      useEdit: () => useReorderStops(ROUTE_ID),
      variables: [3, 1, 2],
      api: reorderRouteStops,
      apiArgs: [ROUTE_ID, [3, 1, 2]],
      optimistic: (route: RouteResponse) => {
        expect(route.stops.map((stop) => stop.id)).toEqual([3, 1, 2]);
        expect(route.path).toEqual(makeEmptyPath("PENDING"));
      },
      fallback: "Couldn't reorder the stops",
    },
  ] as const;

  describe.each(cases)(
    "$name",
    ({ useEdit, variables, api, apiArgs, optimistic, fallback }) => {
      type Mutate = (variables: unknown) => void;
      type MutateAsync = (variables: unknown) => Promise<unknown>;

      it("shows the edit at once, then the server's route, and refreshes the route and chat list", async () => {
        const request = deferred<RouteReply>();
        const fromServer = cachedRoute({
          name: "From server",
          path: makeReadyPath({ distanceMeters: 9 }),
        });
        jest.mocked(api).mockReturnValue(request.promise);
        const queryClient = seededClient();
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient,
        });

        await act(() => {
          (result.current.mutate as Mutate)(variables);
        });

        await waitFor(() => optimistic(routeIn(queryClient)!));
        expect(api).toHaveBeenCalledWith(...apiArgs);

        await act(async () => {
          request.resolve(axiosResponse(fromServer));
        });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(routeIn(queryClient)).toEqual(fromServer);
        expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(true);
        expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
      });

      it("rolls back and shows an error when the edit fails", async () => {
        const before = cachedRoute();
        jest
          .mocked(api)
          .mockRejectedValue(axiosError(500, { message: "Server says no" }));
        const queryClient = seededClient(before);
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient,
        });

        await run(() =>
          (result.current.mutateAsync as MutateAsync)(variables).catch(
            () => {},
          ),
        );

        expect(routeIn(queryClient)).toEqual(before);
        expect(toast.error).toHaveBeenCalledWith("Server says no");
        expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(true);
        expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(false);
      });

      it(`falls back to "${fallback}"`, async () => {
        jest.mocked(api).mockRejectedValue(new Error(""));
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient: seededClient(),
        });

        await run(() =>
          (result.current.mutateAsync as MutateAsync)(variables).catch(
            () => {},
          ),
        );

        expect(toast.error).toHaveBeenCalledWith(fallback);
      });
    },
  );

  it("sends the edit without an optimistic update when the route is not cached", async () => {
    const fromServer = cachedRoute({ travelMode: "DRIVING" });
    jest.mocked(updateRoute).mockResolvedValue(axiosResponse(fromServer));
    const queryClient = seededClient(null);
    const { result } = await renderHookWithProviders(
      () => useSetTravelMode(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync("DRIVING"));

    expect(routeIn(queryClient)).toEqual(fromServer);
  });

  it("does not roll back to nothing when an uncached route fails to update", async () => {
    jest.mocked(updateRoute).mockRejectedValue(new Error(""));
    const queryClient = seededClient(null);
    const { result } = await renderHookWithProviders(
      () => useSetTravelMode(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync("DRIVING").catch(() => {}));

    expect(routeIn(queryClient)).toBeUndefined();
    expect(toast.error).toHaveBeenCalledWith("Couldn't change the travel mode");
  });

  it("switches the path off when fewer than two stops remain", async () => {
    jest.mocked(removeRouteStop).mockReturnValue(new Promise(() => {}));
    const queryClient = seededClient(cachedRoute({ stops: STOPS.slice(0, 2) }));
    const { result } = await renderHookWithProviders(
      () => useRemoveStop(ROUTE_ID),
      { queryClient },
    );

    await act(() => {
      result.current.mutate(1);
    });

    await waitFor(() =>
      expect(routeIn(queryClient)?.stops.map((stop) => stop.id)).toEqual([2]),
    );
    expect(routeIn(queryClient)?.path).toEqual(makeEmptyPath("NONE"));
  });

  it("drops stop ids it does not know while reordering", async () => {
    jest.mocked(reorderRouteStops).mockReturnValue(new Promise(() => {}));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useReorderStops(ROUTE_ID),
      { queryClient },
    );

    await act(() => {
      result.current.mutate([2, 99, 1]);
    });

    await waitFor(() =>
      expect(routeIn(queryClient)?.stops.map((stop) => stop.id)).toEqual([
        2, 1,
      ]),
    );
  });

  it("does not refresh a chat list for a route outside any chat", async () => {
    jest
      .mocked(updateRoute)
      .mockResolvedValue(axiosResponse(cachedRoute({ chatId: null })));
    const queryClient = seededClient(cachedRoute({ chatId: null }));
    const { result } = await renderHookWithProviders(
      () => useSetTravelMode(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync("DRIVING"));

    expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(false);
  });

  describe("queued edits", () => {
    it("runs edits one at a time and keeps later optimistic edits until the last one answers", async () => {
      const first = deferred<RouteReply>();
      const second = deferred<RouteReply>();
      jest.mocked(updateRoute).mockReturnValueOnce(first.promise);
      jest.mocked(removeRouteStop).mockReturnValueOnce(second.promise);
      const queryClient = seededClient();
      const { result } = await renderHookWithProviders(
        () => ({
          mode: useSetTravelMode(ROUTE_ID),
          remove: useRemoveStop(ROUTE_ID),
        }),
        { queryClient },
      );

      await act(() => {
        result.current.mode.mutate("DRIVING");
        result.current.remove.mutate(3);
      });
      await waitFor(() => expect(routeIn(queryClient)?.stops).toHaveLength(2));
      expect(routeIn(queryClient)?.travelMode).toBe("DRIVING");
      expect(removeRouteStop).not.toHaveBeenCalled();

      // The first answer predates the second edit: showing it would bring stop 3 back.
      await act(async () => {
        first.resolve(axiosResponse(cachedRoute({ travelMode: "DRIVING" })));
      });
      await waitFor(() =>
        expect(removeRouteStop).toHaveBeenCalledWith(ROUTE_ID, 3),
      );
      expect(routeIn(queryClient)?.stops.map((stop) => stop.id)).toEqual([
        1, 2,
      ]);
      expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(false);

      const final = cachedRoute({
        travelMode: "DRIVING",
        stops: STOPS.slice(0, 2),
        name: "Final",
      });
      await act(async () => {
        second.resolve(axiosResponse(final));
      });
      await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
      expect(routeIn(queryClient)).toEqual(final);
      expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(true);
    });

    it("keeps the later optimistic edit when an earlier queued edit fails", async () => {
      const first = deferred<RouteReply>();
      jest.mocked(updateRoute).mockReturnValueOnce(first.promise);
      jest.mocked(removeRouteStop).mockReturnValueOnce(new Promise(() => {}));
      const queryClient = seededClient();
      const { result } = await renderHookWithProviders(
        () => ({
          mode: useSetTravelMode(ROUTE_ID),
          remove: useRemoveStop(ROUTE_ID),
        }),
        { queryClient },
      );
      await act(() => {
        result.current.mode.mutate("DRIVING");
        result.current.remove.mutate(3);
      });
      await waitFor(() => expect(routeIn(queryClient)?.stops).toHaveLength(2));

      await act(async () => {
        first.reject(new Error(""));
      });

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          "Couldn't change the travel mode",
        ),
      );
      expect(routeIn(queryClient)?.stops.map((stop) => stop.id)).toEqual([
        1, 2,
      ]);
      expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(false);
    });
  });
});

describe("server-confirmed route edits", () => {
  const cases = [
    {
      name: "useRenameRoute",
      useEdit: () => useRenameRoute(ROUTE_ID),
      variables: "New name",
      api: updateRoute,
      apiArgs: [ROUTE_ID, { name: "New name" }],
      marksViewsStale: true,
      reloadsOnError: false,
      fallback: "Couldn't rename the route",
    },
    {
      name: "useCompleteRoute",
      useEdit: () => useCompleteRoute(ROUTE_ID),
      variables: {
        finishedOn: "2026-01-14",
        participantIds: [1, 2],
        visibility: "FRIENDS",
      },
      api: completeRoute,
      apiArgs: [
        ROUTE_ID,
        {
          finishedOn: "2026-01-14",
          participantIds: [1, 2],
          visibility: "FRIENDS",
        },
      ],
      marksViewsStale: true,
      reloadsOnError: true,
      fallback: "Couldn't save the finished route",
    },
    {
      name: "useReopenRoute",
      useEdit: () => useReopenRoute(ROUTE_ID),
      variables: undefined,
      api: reopenRoute,
      apiArgs: [ROUTE_ID],
      marksViewsStale: true,
      reloadsOnError: true,
      fallback: "Couldn't mark the route as not done",
    },
    {
      name: "useAddStop",
      useEdit: () => useAddStop(ROUTE_ID),
      variables: PLACE,
      api: addRouteStop,
      apiArgs: [ROUTE_ID, PLACE, "client-1"],
      marksViewsStale: false,
      reloadsOnError: true,
      fallback: "Couldn't add the place",
    },
  ] as const;

  describe.each(cases)(
    "$name",
    ({
      useEdit,
      variables,
      api,
      apiArgs,
      marksViewsStale,
      reloadsOnError,
      fallback,
    }) => {
      type MutateAsync = (variables: unknown) => Promise<unknown>;

      it("caches the server's route and refreshes the chat list", async () => {
        const fromServer = cachedRoute({ name: "From server" });
        jest.mocked(api).mockResolvedValue(axiosResponse(fromServer));
        const queryClient = seededClient();
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient,
        });

        await run(() => (result.current.mutateAsync as MutateAsync)(variables));

        expect(api).toHaveBeenCalledWith(...apiArgs);
        expect(routeIn(queryClient)).toEqual(fromServer);
        expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
        expect(isInvalidated(queryClient, ["feed"])).toBe(marksViewsStale);
        expect(isInvalidated(queryClient, ["profiles", "anna", "routes"])).toBe(
          marksViewsStale,
        );
        expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(false);
      });

      it("does not refresh a chat list for a route outside any chat", async () => {
        jest
          .mocked(api)
          .mockResolvedValue(axiosResponse(cachedRoute({ chatId: null })));
        const queryClient = seededClient();
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient,
        });

        await run(() => (result.current.mutateAsync as MutateAsync)(variables));

        expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(false);
      });

      it("shows the server's error", async () => {
        jest
          .mocked(api)
          .mockRejectedValue(
            axiosError(409, { message: "Someone else changed it" }),
          );
        const before = cachedRoute();
        const queryClient = seededClient(before);
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient,
        });

        await run(() =>
          (result.current.mutateAsync as MutateAsync)(variables).catch(
            () => {},
          ),
        );

        expect(toast.error).toHaveBeenCalledWith("Someone else changed it");
        expect(routeIn(queryClient)).toEqual(before);
        expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(reloadsOnError);
      });

      it(`falls back to "${fallback}"`, async () => {
        jest.mocked(api).mockRejectedValue(new Error(""));
        const { result } = await renderHookWithProviders(() => useEdit(), {
          queryClient: seededClient(),
        });

        await run(() =>
          (result.current.mutateAsync as MutateAsync)(variables).catch(
            () => {},
          ),
        );

        expect(toast.error).toHaveBeenCalledWith(fallback);
      });
    },
  );

  it("waits for an earlier edit of the same route before sending", async () => {
    const first = deferred<RouteReply>();
    jest.mocked(updateRoute).mockReturnValueOnce(first.promise);
    jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(cachedRoute()));
    const { result } = await renderHookWithProviders(
      () => ({ rename: useRenameRoute(ROUTE_ID), add: useAddStop(ROUTE_ID) }),
      { queryClient: seededClient() },
    );

    await act(() => {
      result.current.rename.mutate("New name");
      result.current.add.mutate(PLACE);
    });
    expect(addRouteStop).not.toHaveBeenCalled();

    await act(async () => {
      first.resolve(axiosResponse(cachedRoute({ name: "New name" })));
    });

    await waitFor(() =>
      expect(addRouteStop).toHaveBeenCalledWith(ROUTE_ID, PLACE, "client-1"),
    );
  });
});

describe("useCompleteRoute and the stop by stop progress", () => {
  const PROGRESS_KEY = ["route-progress", ROUTE_ID];
  const finished = cachedRoute({ completion: makeCompletion() });

  afterEach(() => clearRouteProgress());

  /** Submits the details; the server answers only when `answer` runs. */
  async function submit(route: RouteResponse) {
    const reply = deferred<RouteReply>();
    jest.mocked(completeRoute).mockReturnValue(reply.promise);
    const queryClient = seededClient(route);
    queryClient.setQueryData(PROGRESS_KEY, [1]);
    await saveRouteProgress(ROUTE_ID, [1]);
    const { result, unmount } = await renderHookWithProviders(
      () => useCompleteRoute(ROUTE_ID),
      { queryClient },
    );
    await act(() => {
      result.current.mutate({
        finishedOn: "2026-01-14",
        participantIds: [1, 2],
        visibility: "FRIENDS",
      });
    });
    await waitFor(() => expect(completeRoute).toHaveBeenCalled());
    const answer = () =>
      run(async () => reply.resolve(axiosResponse(finished)));
    return { queryClient, unmount, answer };
  }

  it("ends the progress when the screen closed before the answer", async () => {
    const { queryClient, unmount, answer } = await submit(cachedRoute());

    await unmount();
    await answer();

    expect(routeIn(queryClient)).toEqual(finished);
    expect(queryClient.getQueryData(PROGRESS_KEY)).toBeNull();
    await expect(getRouteProgress(ROUTE_ID)).resolves.toBeNull();
  });

  it("ends the progress when a live event brings the finished route first", async () => {
    const { queryClient, answer } = await submit(cachedRoute());

    await act(() => {
      queryClient.setQueryData(ROUTE_KEY, finished);
    });
    await answer();

    expect(queryClient.getQueryData(PROGRESS_KEY)).toBeNull();
    await expect(getRouteProgress(ROUTE_ID)).resolves.toBeNull();
  });

  it("keeps the progress when the details of a finished route change", async () => {
    const { queryClient, answer } = await submit(finished);

    await answer();

    expect(queryClient.getQueryData(PROGRESS_KEY)).toEqual([1]);
    await expect(getRouteProgress(ROUTE_ID)).resolves.toEqual([1]);
  });
});

describe("useDeleteRoute", () => {
  it("marks everything about the route stale and refreshes the chat list", async () => {
    jest.mocked(deleteRoute).mockResolvedValue(axiosResponse(undefined));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useDeleteRoute(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync(CHAT_ID));

    expect(deleteRoute).toHaveBeenCalledWith(ROUTE_ID);
    expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(true);
    expect(
      isInvalidated(queryClient, ["routes", ROUTE_ID, "suggestions"]),
    ).toBe(true);
    expect(isInvalidated(queryClient, CHAT_ROUTES_KEY)).toBe(true);
    expect(isInvalidated(queryClient, ["feed"])).toBe(true);
    expect(isInvalidated(queryClient, ["profiles", "anna", "routes"])).toBe(
      true,
    );
    expect(routeIn(queryClient)).toBeDefined();
  });

  it.each([
    {
      error: axiosError(403, { message: "Only the creator can delete" }),
      toastText: "Only the creator can delete",
    },
    { error: new Error(""), toastText: "Couldn't delete the route" },
  ])("shows $toastText when deleting fails", async ({ error, toastText }) => {
    jest.mocked(deleteRoute).mockRejectedValue(error);
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useDeleteRoute(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync(CHAT_ID).catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith(toastText);
    expect(isInvalidated(queryClient, ROUTE_KEY)).toBe(false);
  });
});

describe("useSetInterests", () => {
  it("sends the categories and caches the server's route", async () => {
    const fromServer = cachedRoute({ name: "With interests" });
    jest.mocked(setRouteInterests).mockResolvedValue(axiosResponse(fromServer));
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useSetInterests(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync(["MUSEUMS", "VIEWPOINTS"]));

    expect(setRouteInterests).toHaveBeenCalledWith(ROUTE_ID, [
      "MUSEUMS",
      "VIEWPOINTS",
    ]);
    expect(routeIn(queryClient)).toEqual(fromServer);
  });

  it("leaves error handling to the caller", async () => {
    const error = axiosError(500);
    jest.mocked(setRouteInterests).mockRejectedValue(error);
    const queryClient = seededClient();
    const { result } = await renderHookWithProviders(
      () => useSetInterests(ROUTE_ID),
      { queryClient },
    );

    await run(() => result.current.mutateAsync(["MUSEUMS"]).catch(() => {}));

    await waitFor(() => expect(result.current.error).toBe(error));
    expect(toast.error).not.toHaveBeenCalled();
    expect(routeIn(queryClient)).toEqual(cachedRoute());
  });
});

describe("clientId across retries", () => {
  const sentRouteKeys = () =>
    jest.mocked(createRoute).mock.calls.map(([, body]) => body.clientId);
  const sentStopKeys = () =>
    jest.mocked(addRouteStop).mock.calls.map(([, , clientId]) => clientId);

  describe("useCreateRoute", () => {
    it("resends the same key when the same route is retried after a failure", async () => {
      jest
        .mocked(createRoute)
        .mockRejectedValueOnce(networkError())
        .mockResolvedValueOnce(axiosResponse(cachedRoute({ id: 301 })));
      const { result } = await renderHookWithProviders(() =>
        useCreateRoute(CHAT_ID),
      );

      await run(() =>
        result.current.mutateAsync({ name: "Walk" }).catch(() => {}),
      );
      await run(() => result.current.mutateAsync({ name: "Walk" }));

      expect(sentRouteKeys()).toEqual(["client-1", "client-1"]);
    });

    it("sends a new key when the form changed before the retry", async () => {
      jest.mocked(createRoute).mockRejectedValue(networkError());
      const { result } = await renderHookWithProviders(() =>
        useCreateRoute(CHAT_ID),
      );

      await run(() =>
        result.current.mutateAsync({ name: "Walk" }).catch(() => {}),
      );
      await run(() =>
        result.current.mutateAsync({ name: "Evening walk" }).catch(() => {}),
      );

      expect(sentRouteKeys()).toEqual(["client-1", "client-2"]);
    });

    it("sends a new key for the same route after a success", async () => {
      jest
        .mocked(createRoute)
        .mockResolvedValue(axiosResponse(cachedRoute({ id: 301 })));
      const { result } = await renderHookWithProviders(() =>
        useCreateRoute(CHAT_ID),
      );

      await run(() => result.current.mutateAsync({ name: "Walk" }));
      await run(() => result.current.mutateAsync({ name: "Walk" }));

      expect(sentRouteKeys()).toEqual(["client-1", "client-2"]);
    });
  });

  describe("useAddStop", () => {
    it("resends the same key when the same place is retried after a failure", async () => {
      jest
        .mocked(addRouteStop)
        .mockRejectedValueOnce(networkError())
        .mockResolvedValueOnce(axiosResponse(cachedRoute()));
      const { result } = await renderHookWithProviders(
        () => useAddStop(ROUTE_ID),
        { queryClient: seededClient() },
      );

      await run(() => result.current.mutateAsync(PLACE).catch(() => {}));
      await run(() => result.current.mutateAsync(PLACE));

      expect(sentStopKeys()).toEqual(["client-1", "client-1"]);
    });

    it("sends a new key for another place", async () => {
      jest.mocked(addRouteStop).mockRejectedValue(networkError());
      const { result } = await renderHookWithProviders(
        () => useAddStop(ROUTE_ID),
        { queryClient: seededClient() },
      );

      await run(() => result.current.mutateAsync(PLACE).catch(() => {}));
      await run(() =>
        result.current
          .mutateAsync(makePlace({ osmId: "N2", name: "Other" }))
          .catch(() => {}),
      );

      expect(sentStopKeys()).toEqual(["client-1", "client-2"]);
    });

    it("sends a new key for the same place after a success", async () => {
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(cachedRoute()));
      const { result } = await renderHookWithProviders(
        () => useAddStop(ROUTE_ID),
        { queryClient: seededClient() },
      );

      await run(() => result.current.mutateAsync(PLACE));
      await run(() => result.current.mutateAsync(PLACE));

      expect(sentStopKeys()).toEqual(["client-1", "client-2"]);
    });
  });

  describe("useCreateRouteWithPlace", () => {
    it("keeps both keys when the create is retried after a failure", async () => {
      const created = cachedRoute({ id: 301, stops: [] });
      jest
        .mocked(createRoute)
        .mockRejectedValueOnce(networkError())
        .mockResolvedValueOnce(axiosResponse(created));
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(created));
      const { result } = await renderHookWithProviders(() =>
        useCreateRouteWithPlace(CHAT_ID),
      );
      const variables = { route: { name: "Trip" }, place: PLACE };

      await run(() => result.current.mutateAsync(variables).catch(() => {}));
      await run(() => result.current.mutateAsync(variables));

      expect(sentRouteKeys()).toEqual(["client-1", "client-1"]);
      expect(sentStopKeys()).toEqual(["client-2"]);
    });

    it("sends new keys for both after a success", async () => {
      const created = cachedRoute({ id: 301, stops: [] });
      jest.mocked(createRoute).mockResolvedValue(axiosResponse(created));
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(created));
      const { result } = await renderHookWithProviders(() =>
        useCreateRouteWithPlace(CHAT_ID),
      );
      const variables = { route: { name: "Trip" }, place: PLACE };

      await run(() => result.current.mutateAsync(variables));
      await run(() => result.current.mutateAsync(variables));

      expect(sentRouteKeys()).toEqual(["client-1", "client-3"]);
      expect(sentStopKeys()).toEqual(["client-2", "client-4"]);
    });
  });
});
