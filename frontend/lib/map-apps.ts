import { Linking, Platform } from "react-native";
import { toast } from "sonner-native";
import MapApps from "@/modules/map-apps/src/MapAppsModule";
import { getFreshLocation } from "@/lib/current-location";
import {
  GOOGLE_MAPS_DIRECTIONS_URL,
  MAPY_ROUTE_URL,
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
  getMapyDirectionsUrl,
  getOlderStopAppleMapsUrl,
  getStopAppleMapsUrl,
  getStopGeoUrl,
  getStopNavigationUrl,
  type Coordinates,
} from "@/lib/map-link";
import type {
  ChatPlace,
  RouteResponse,
  RouteStopResponse,
  TravelMode,
} from "@/lib/types/api";

const GOOGLE_MAPS_SCHEME = "comgooglemaps://";
const APPLE_MAPS_SCHEME = "maps://";
const GEO_SCHEME = "geo:0,0";
const NAVIGATION_SCHEME = "geo-navigation://";

export type MapApp = "google" | "apple" | "mapy";

export type MapSupport = {
  routeApps: MapApp[];
  canOpenStop: boolean;
};

type MapAppSettings = {
  name: string;
  maxStops: number;
  getUrl: (
    stops: RouteStopResponse[],
    travelMode: TravelMode,
    location: Coordinates | null,
  ) => string | null;
  needsLocation?: boolean;
  android?: { packageName: string; url: string };
};

export const MAP_APPS: Record<MapApp, MapAppSettings> = {
  google: {
    name: "Google Maps",
    maxStops: 10,
    getUrl: getGoogleMapsDirectionsUrl,
    android: {
      packageName: "com.google.android.apps.maps",
      url: GOOGLE_MAPS_DIRECTIONS_URL,
    },
  },
  apple: {
    name: "Apple Maps",
    maxStops: 10,
    getUrl: getAppleMapsDirectionsUrl,
  },
  mapy: {
    name: "Mapy",
    maxStops: 16,
    getUrl: getMapyDirectionsUrl,
    needsLocation: true,
    android: { packageName: "cz.seznam.mapy", url: MAPY_ROUTE_URL },
  },
};

export async function getMapSupport(): Promise<MapSupport> {
  const [routeApps, canOpenStop] = await Promise.all([
    getRouteApps(),
    Platform.OS === "ios" || canOpenScheme(GEO_SCHEME),
  ]);
  return { routeApps, canOpenStop };
}

async function getRouteApps(): Promise<MapApp[]> {
  if (Platform.OS === "android") return getInstalledAndroidApps();

  const [hasGoogleMaps, hasAppleMaps] = await Promise.all([
    canOpenScheme(GOOGLE_MAPS_SCHEME),
    supportsAppleMapsDirections() && canOpenScheme(APPLE_MAPS_SCHEME),
  ]);
  const apps: MapApp[] = [];
  if (hasGoogleMaps) apps.push("google");
  if (hasAppleMaps) apps.push("apple");
  apps.push("mapy");
  return apps;
}

function getInstalledAndroidApps() {
  return (Object.keys(MAP_APPS) as MapApp[]).filter((app) => {
    const { android } = MAP_APPS[app];
    return android && MapApps?.canOpen(android.url, android.packageName);
  });
}

export function getUnavailableReason(
  app: MapApp,
  { stops, travelMode }: RouteResponse,
) {
  const { maxStops } = MAP_APPS[app];
  if (stops.length > maxStops) return `Up to ${maxStops} stops`;

  const keepsOnlyOneStop = app === "apple" && travelMode === "WALKING";
  return keepsOnlyOneStop && stops.length > 1
    ? "Unavailable in walking mode"
    : null;
}

export async function openRouteInMaps(
  route: RouteResponse,
  app: MapApp,
  signal: AbortSignal,
) {
  const { name, android, getUrl, needsLocation } = MAP_APPS[app];
  const location = needsLocation ? await getFreshLocation(signal) : null;
  if (signal.aborted) return;

  const url = getUrl(route.stops, route.travelMode, location);
  if (!url) return;

  try {
    if (MapApps && android) {
      await MapApps.open(url, android.packageName);
    } else {
      await Linking.openURL(url);
    }
  } catch {
    if (!signal.aborted) toast.error(`Couldn't open ${name}`);
  }
}

export async function openStopInMaps(place: ChatPlace, travelMode: TravelMode) {
  for (const url of await getStopUrls(place, travelMode)) {
    if (await openUrl(url)) return true;
  }
  toast.error("Couldn't open a map app");
  return false;
}

async function getStopUrls(place: ChatPlace, travelMode: TravelMode) {
  if (Platform.OS === "android") return [getStopGeoUrl(place)];

  const appleMapsUrl = supportsAppleMapsDirections()
    ? getStopAppleMapsUrl(place, travelMode)
    : getOlderStopAppleMapsUrl(place, travelMode);
  return (await canOpenScheme(NAVIGATION_SCHEME))
    ? [getStopNavigationUrl(place), appleMapsUrl]
    : [appleMapsUrl];
}

async function openUrl(url: string) {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

async function canOpenScheme(scheme: string) {
  try {
    return await Linking.canOpenURL(scheme);
  } catch {
    return false;
  }
}

function supportsAppleMapsDirections() {
  const [major, minor = 0] = String(Platform.Version).split(".").map(Number);
  return major > 18 || (major === 18 && minor >= 4);
}
