import type { ChatPlace, RouteStopResponse, TravelMode } from "@/lib/types/api";

export const GOOGLE_MAPS_DIRECTIONS_URL = "https://www.google.com/maps/dir/";
const APPLE_MAPS_DIRECTIONS_URL = "https://maps.apple.com/directions";
const OLDER_APPLE_MAPS_URL = "https://maps.apple.com/";
const STOP_GEO_URL = "geo:0,0";
const STOP_NAVIGATION_URL = "geo-navigation:///directions";

const TRAVEL_MODES: Record<TravelMode, string> = {
  WALKING: "walking",
  DRIVING: "driving",
};

const OLDER_APPLE_TRAVEL_MODES: Record<TravelMode, string> = {
  WALKING: "w",
  DRIVING: "d",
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

export function getStopGeoUrl(place: ChatPlace) {
  return `${STOP_GEO_URL}?q=${getPoint(place)}(${encodeGeoLabel(place.name)})`;
}

export function getStopNavigationUrl(place: ChatPlace) {
  return buildUrl(STOP_NAVIGATION_URL, [["destination", getPoint(place)]]);
}

export function getStopAppleMapsUrl(place: ChatPlace, travelMode: TravelMode) {
  return buildUrl(APPLE_MAPS_DIRECTIONS_URL, [
    ["destination", getPoint(place)],
    ["mode", TRAVEL_MODES[travelMode]],
  ]);
}

export function getOlderStopAppleMapsUrl(
  place: ChatPlace,
  travelMode: TravelMode,
) {
  return buildUrl(OLDER_APPLE_MAPS_URL, [
    ["daddr", getPoint(place)],
    ["dirflg", OLDER_APPLE_TRAVEL_MODES[travelMode]],
  ]);
}

function getRoutePoints(stops: RouteStopResponse[]) {
  const points = stops.map(({ place }) => getPoint(place));
  return { waypoints: points.slice(0, -1), destination: points.at(-1) };
}

function getPoint({ latitude, longitude }: ChatPlace) {
  return `${latitude},${longitude}`;
}

function encodeGeoLabel(name: string) {
  return encodeURIComponent(name.replaceAll("&", "+"))
    .replaceAll("(", "%28")
    .replaceAll(")", "%29");
}

function buildUrl(base: string, params: UrlParam[]) {
  const query = params
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `${base}?${query}`;
}
