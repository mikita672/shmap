import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  getRouteProgress,
  removeRouteProgress,
  saveRouteProgress,
} from "@/lib/storage/route-progress";

function routeProgressQueryOptions(routeId: number) {
  return queryOptions({
    queryKey: ["route-progress", routeId],
    queryFn: () => getRouteProgress(routeId),
    staleTime: "static",
    networkMode: "always",
  });
}

function setRouteProgress(
  queryClient: QueryClient,
  routeId: number,
  next: number[] | null,
) {
  const { queryKey } = routeProgressQueryOptions(routeId);
  void queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData(queryKey, next);
  void (next ? saveRouteProgress(routeId, next) : removeRouteProgress(routeId));
}

export function endRouteProgress(queryClient: QueryClient, routeId: number) {
  setRouteProgress(queryClient, routeId, null);
}

export function useRouteProgress(routeId: number) {
  const queryClient = useQueryClient();
  const options = routeProgressQueryOptions(routeId);
  const { data: passedStopIds = null, isPending } = useQuery(options);

  return {
    passedStopIds,
    isPending,
    start: () => setRouteProgress(queryClient, routeId, []),
    passStop: (stopId: number) => {
      const passed = queryClient.getQueryData(options.queryKey) ?? [];
      if (passed.includes(stopId)) return;
      setRouteProgress(queryClient, routeId, [...passed, stopId]);
    },
    end: () => endRouteProgress(queryClient, routeId),
  };
}
