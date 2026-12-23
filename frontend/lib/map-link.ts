import type { ChatPlace, RouteStopResponse, TravelMode } from "@/lib/types/api";

export const GOOGLE_MAPS_DIRECTIONS_URL = "https://www.google.com/maps/dir/";
const APPLE_MAPS_DIRECTIONS_URL = "https://maps.apple.com/directions";
const OLDER_APPLE_MAPS_URL = "https://maps.apple.com/";
export const MAPY_ROUTE_URL = "https://mapy.com/fnc/v1/route";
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

const MAPY_ROUTE_TYPES: Record<TravelMode, string> = {
  WALKING: "foot_fast",
  DRIVING: "car_fast",
};

type UrlParam = [key: string, value: string];

export type Coordinates = Pick<ChatPlace, "latitude" | "longitude">;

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

export function getMapyDirectionsUrl(
  stops: RouteStopResponse[],
  travelMode: TravelMode,
  location: Coordinates | null,
) {
  const points = stops.map(({ place }) => getLongitudeFirstPoint(place));
  const end = points.pop();
  if (end === undefined) return null;

  const start = location ? getLongitudeFirstPoint(location) : points.shift();
  const canNavigate = location !== null || start === undefined;

  const params: UrlParam[] = [];
  if (start !== undefined) params.push(["start", start]);
  params.push(["end", end]);
  if (points.length > 0) params.push(["waypoints", points.join(";")]);
  params.push(["routeType", MAPY_ROUTE_TYPES[travelMode]]);
  if (canNavigate) params.push(["navigate", "true"]);

  return buildUrl(MAPY_ROUTE_URL, params);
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

function getLongitudeFirstPoint({ latitude, longitude }: Coordinates) {
  return `${longitude},${latitude}`;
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
