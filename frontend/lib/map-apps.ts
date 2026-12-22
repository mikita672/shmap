import { Linking, Platform } from "react-native";
import { toast } from "sonner-native";
import MapApps from "@/modules/map-apps/src/MapAppsModule";
import {
  GOOGLE_MAPS_DIRECTIONS_URL,
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
} from "@/lib/map-link";
import type { RouteResponse } from "@/lib/types/api";

const GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps";
const GOOGLE_MAPS_SCHEME = "comgooglemaps://";
const APPLE_MAPS_SCHEME = "maps://";
const GEO_SCHEME = "geo:0,0";

export type MapApp = "google" | "apple";

export type MapSupport = {
  routeApps: MapApp[];
  canOpenStop: boolean;
};

export const MAP_APP_NAMES: Record<MapApp, string> = {
  google: "Google Maps",
  apple: "Apple Maps",
};

const DIRECTIONS_URLS = {
  google: getGoogleMapsDirectionsUrl,
  apple: getAppleMapsDirectionsUrl,
};

export async function getMapSupport(): Promise<MapSupport> {
  const [routeApps, canOpenStop] = await Promise.all([
    getRouteApps(),
    Platform.OS === "ios" || canOpenScheme(GEO_SCHEME),
  ]);
  return { routeApps, canOpenStop };
}

async function getRouteApps(): Promise<MapApp[]> {
  if (Platform.OS === "android") {
    return MapApps?.canOpen(GOOGLE_MAPS_DIRECTIONS_URL, GOOGLE_MAPS_PACKAGE)
      ? ["google"]
      : [];
  }

  const [hasGoogleMaps, hasAppleMaps] = await Promise.all([
    canOpenScheme(GOOGLE_MAPS_SCHEME),
    supportsAppleMapsDirections() && canOpenScheme(APPLE_MAPS_SCHEME),
  ]);
  const apps: MapApp[] = [];
  if (hasGoogleMaps) apps.push("google");
  if (hasAppleMaps) apps.push("apple");
  return apps;
}

export function canTakeRoute(app: MapApp, route: RouteResponse) {
  const keepsOnlyOneStop = app === "apple" && route.travelMode === "WALKING";
  return !keepsOnlyOneStop || route.stops.length <= 1;
}

export async function openRouteInMaps(route: RouteResponse, app: MapApp) {
  const url = DIRECTIONS_URLS[app](route.stops, route.travelMode);
  if (!url) return;

  try {
    if (MapApps) {
      await MapApps.open(url, GOOGLE_MAPS_PACKAGE);
    } else {
      await Linking.openURL(url);
    }
  } catch {
    toast.error(`Couldn't open ${MAP_APP_NAMES[app]}`);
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
