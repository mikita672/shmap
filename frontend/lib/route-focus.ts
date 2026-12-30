import type { LngLat } from "@maplibre/maplibre-react-native";

let pendingFocus: { routeId: number; point: LngLat } | null = null;

export function setRouteFocus(routeId: number, point: LngLat) {
  pendingFocus = { routeId, point };
}

export function peekRouteFocus(routeId: number) {
  return pendingFocus?.routeId === routeId ? pendingFocus.point : null;
}

export function takeRouteFocus(routeId: number) {
  const point = peekRouteFocus(routeId);
  if (point) pendingFocus = null;
  return point;
}
