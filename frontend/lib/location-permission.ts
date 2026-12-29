import { PermissionsAndroid, Platform } from "react-native";
import { LocationManager } from "@maplibre/maplibre-react-native";
import { enqueuePermissionRequest } from "@/lib/permission-queue";

export function hasLocationPermission(): Promise<boolean> {
  if (Platform.OS === "android") {
    return PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
  }
  return enqueuePermissionRequest(() => LocationManager.requestPermissions());
}
