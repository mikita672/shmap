import { Linking, Platform } from "react-native";
import { toast } from "sonner-native";
import AppChooser from "@/modules/app-chooser/src/AppChooserModule";
import MapApps from "@/modules/map-apps/src/MapAppsModule";
import {
  GOOGLE_MAPS_DIRECTIONS_URL,
  getGoogleMapsDirectionsUrl,
} from "@/lib/map-link";
import type { RouteResponse } from "@/lib/types/api";

const GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps";
const GOOGLE_MAPS_SCHEME = "comgooglemaps://";
const APPLE_MAPS_SCHEME = "maps://";

export type MapApp = "google" | "apple";

export const MAP_APP_NAMES: Record<MapApp, string> = {
  google: "Google Maps",
  apple: "Apple Maps",
};

export async function getMapApps(): Promise<MapApp[]> {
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

export async function openRouteInMaps(route: RouteResponse) {
  const url = getGoogleMapsDirectionsUrl(route.stops, route.travelMode);
  if (!url) return;

  try {
    if (AppChooser) {
      await AppChooser.openWithChooser(url, "Open route with");
    } else {
      await Linking.openURL(url);
    }
  } catch {
    toast.error("Couldn't open map apps");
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
