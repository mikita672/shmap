import { queryOptions, useQuery } from "@tanstack/react-query";
import { getMapApps } from "@/lib/map-apps";

export const mapAppsQueryOptions = queryOptions({
  queryKey: ["map-apps"],
  queryFn: getMapApps,
  staleTime: 0,
  gcTime: Infinity,
  networkMode: "always",
});

export function useMapApps() {
  return useQuery(mapAppsQueryOptions);
}
