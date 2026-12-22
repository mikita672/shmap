import type { RouteStopResponse, TravelMode } from "@/lib/types/api";

export const GOOGLE_MAPS_DIRECTIONS_URL = "https://www.google.com/maps/dir/";
const APPLE_MAPS_DIRECTIONS_URL = "https://maps.apple.com/directions";

const TRAVEL_MODES: Record<TravelMode, string> = {
  WALKING: "walking",
  DRIVING: "driving",
};

type UrlParam = [key: string, value: string];

export function getGoogleMapsDirectionsUrl(
  stops: RouteStopResponse[],
  travelMode: TravelMode,
) {
  const { waypoints, destination } = getRoutePoints(stops);
  if (destination === undefined) return null;

  const params: UrlParam[] = [
    ["api", "1"],
    ["destination", destination],
    ["travelmode", TRAVEL_MODES[travelMode]],
    ["dir_action", "navigate"],
  ];
  if (waypoints.length > 0) params.push(["waypoints", waypoints.join("|")]);

  return buildUrl(GOOGLE_MAPS_DIRECTIONS_URL, params);
}

export function getAppleMapsDirectionsUrl(
  stops: RouteStopResponse[],
  travelMode: TravelMode,
) {
  const { waypoints, destination } = getRoutePoints(stops);
  if (destination === undefined) return null;

  return buildUrl(APPLE_MAPS_DIRECTIONS_URL, [
    ["destination", destination],
    ...waypoints.map((waypoint): UrlParam => ["waypoint", waypoint]),
    ["mode", TRAVEL_MODES[travelMode]],
  ]);
}

function getRoutePoints(stops: RouteStopResponse[]) {
  const points = stops.map(
    ({ place }) => `${place.latitude},${place.longitude}`,
  );
  return { waypoints: points.slice(0, -1), destination: points.at(-1) };
}

function buildUrl(base: string, params: UrlParam[]) {
  const query = params
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `${base}?${query}`;
}
