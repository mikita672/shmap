import type { RefObject } from "react";
import type {
  CameraRef,
  GeolocationPosition,
  LngLat,
  LngLatBounds,
  MapRef,
  PixelPoint,
  ViewPadding,
  ViewState,
} from "@maplibre/maplibre-react-native";

export const DEFAULT_ZOOM = 15;
const MS_PER_ZOOM_LEVEL = 250;
const MIN_FLY_DURATION = 800;
const MAX_FLY_DURATION = 2500;
const SETTLE_DELAY = 150;

function halfScreensAway(view: ViewState, point: LngLat, zoom: number): number {
  const [west, south, east, north] = view.bounds;
  const scale = 2 ** (view.zoom - zoom);
  const halfWidth = ((east - west) / 2) * scale;
  const halfHeight = ((north - south) / 2) * scale;

  return Math.max(
    Math.abs(point[0] - view.center[0]) / halfWidth,
    Math.abs(point[1] - view.center[1]) / halfHeight,
  );
}

export function getFlyDuration(
  view: ViewState,
  target: LngLat,
  zoom: number,
): number {
  const distance = halfScreensAway(view, target, Math.min(view.zoom, zoom));
  const zoomLevels = Math.abs(view.zoom - zoom) + 2 * Math.log2(1 + distance);

  return Math.min(
    Math.max(zoomLevels * MS_PER_ZOOM_LEVEL, MIN_FLY_DURATION),
    MAX_FLY_DURATION,
  );
}

export function waitForAnimation(
  duration: number,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, duration);
    signal.addEventListener("abort", () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

interface FlyToUserOptions {
  mapRef: RefObject<MapRef | null>;
  cameraRef: RefObject<CameraRef | null>;
  position: GeolocationPosition;
  padding?: ViewPadding;
  signal: AbortSignal;
}

export async function flyToUser({
  mapRef,
  cameraRef,
  position,
  padding,
  signal,
}: FlyToUserOptions): Promise<void> {
  if (!mapRef.current) return;
  const user: LngLat = [position.coords.longitude, position.coords.latitude];
  const view = await mapRef.current.getViewState();
  if (signal.aborted || !cameraRef.current) return;

  const duration = getFlyDuration(view, user, DEFAULT_ZOOM);
  cameraRef.current.flyTo({
    center: user,
    zoom: DEFAULT_ZOOM,
    padding,
    duration,
  });
  await waitForAnimation(duration + SETTLE_DELAY, signal);
}

export function getVisibleCenter(
  { top = 0, right = 0, bottom = 0, left = 0 }: ViewPadding,
  width: number,
  height: number,
): PixelPoint {
  return [
    (left + Math.ceil(width) - right) / 2,
    (top + Math.ceil(height) - bottom) / 2,
  ];
}

export function getBounds(points: LngLat[]): LngLatBounds | null {
  if (points.length === 0) return null;
  const longitudes = points.map(([lng]) => lng);
  const latitudes = points.map(([, lat]) => lat);
  return [
    Math.min(...longitudes),
    Math.min(...latitudes),
    Math.max(...longitudes),
    Math.max(...latitudes),
  ];
}
