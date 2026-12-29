import { Platform } from "react-native";
import {
  LocationManager,
  type GeolocationPosition,
} from "@maplibre/maplibre-react-native";
import { enqueuePermissionRequest } from "@/lib/permission-queue";

const MAX_ACCURACY_METERS = 100;
const MAX_AGE_MS = 60_000;
const MAX_WAIT_MS = 5_000;

type CurrentLocation = { latitude: number; longitude: number };

export async function getCurrentLocation() {
  try {
    if (!(await requestLocationPermission())) return null;
    const position = await LocationManager.getCurrentPosition();
    return position ? toLocation(position) : null;
  } catch {
    return null;
  }
}

export async function getFreshLocation(signal: AbortSignal) {
  try {
    const isGranted = await requestLocationPermission(signal);
    if (!isGranted || signal.aborted) return null;
    const lastPosition = await LocationManager.getCurrentPosition();
    if (signal.aborted) return null;
    const position =
      lastPosition && isFresh(lastPosition)
        ? lastPosition
        : await waitForPosition(signal, isFresh);
    return position && toLocation(position);
  } catch {
    return null;
  }
}

export async function getUserPosition(signal: AbortSignal) {
  try {
    if (Platform.OS === "android") {
      const lastPosition = await LocationManager.getCurrentPosition();
      if (signal.aborted) return null;
      if (lastPosition) return lastPosition;
    }
    return await waitForPosition(signal);
  } catch {
    return null;
  }
}

export function getFreshTimeLeft({ coords, timestamp }: GeolocationPosition) {
  if (coords.accuracy > MAX_ACCURACY_METERS) return 0;
  return Math.max(0, getReadingTime(timestamp) + MAX_AGE_MS - Date.now());
}

function isFresh(position: GeolocationPosition) {
  return getFreshTimeLeft(position) > 0;
}

function waitForPosition(
  signal: AbortSignal,
  isWanted: (position: GeolocationPosition) => boolean = () => true,
) {
  return new Promise<GeolocationPosition | null>((resolve) => {
    const finish = (position: GeolocationPosition | null) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", giveUp);
      LocationManager.removeListener(handlePosition);
      resolve(position);
    };
    const giveUp = () => finish(null);
    const handlePosition = (position: GeolocationPosition) => {
      if (position && isWanted(position)) finish(position);
    };

    const timeout = setTimeout(giveUp, MAX_WAIT_MS);
    signal.addEventListener("abort", giveUp);
    LocationManager.addListener(handlePosition);
  });
}

function requestLocationPermission(signal?: AbortSignal) {
  return enqueuePermissionRequest(async () =>
    signal?.aborted ? false : LocationManager.requestPermissions(),
  );
}

function toLocation({ coords }: GeolocationPosition): CurrentLocation {
  return { latitude: coords.latitude, longitude: coords.longitude };
}

function getReadingTime(timestamp: number) {
  const isInSeconds = Platform.OS === "ios";
  return isInSeconds ? timestamp * 1000 : timestamp;
}
