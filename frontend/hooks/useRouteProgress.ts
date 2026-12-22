import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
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

export function useRouteProgress(routeId: number) {
  const queryClient = useQueryClient();
  const options = routeProgressQueryOptions(routeId);
  const { queryKey } = options;
  const { data: passedStopIds = null } = useQuery(options);

  function update(next: number[] | null) {
    void queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, next);
    void (next
      ? saveRouteProgress(routeId, next)
      : removeRouteProgress(routeId));
  }

  return {
    passedStopIds,
    start: () => update([]),
    passStop: (stopId: number) => {
      const passed = queryClient.getQueryData(queryKey) ?? [];
      if (!passed.includes(stopId)) update([...passed, stopId]);
    },
    end: () => update(null),
  };
}
