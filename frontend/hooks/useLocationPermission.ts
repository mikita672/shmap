import { Platform } from "react-native";
import { LocationManager } from "@maplibre/maplibre-react-native";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { hasLocationPermission } from "@/lib/location-permission";

export const locationPermissionQueryOptions = queryOptions({
  queryKey: ["location-permission"],
  queryFn: async () => {
    const isAllowed = await hasLocationPermission();
    if (isAllowed && Platform.OS === "android") {
      await LocationManager.getCurrentPosition();
    }
    return isAllowed;
  },
  staleTime: 0,
  gcTime: Infinity,
  networkMode: "always",
});

export function useLocationPermission() {
  return useQuery(locationPermissionQueryOptions);
}
