import { queryOptions, useQuery } from "@tanstack/react-query";
import { getMapSupport } from "@/lib/map-apps";

export const mapSupportQueryOptions = queryOptions({
  queryKey: ["map-support"],
  queryFn: getMapSupport,
  staleTime: 0,
  gcTime: Infinity,
  networkMode: "always",
});

export function useMapSupport() {
  return useQuery(mapSupportQueryOptions);
}
