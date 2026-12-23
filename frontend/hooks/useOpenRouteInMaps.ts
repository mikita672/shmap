import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { MAP_APPS, openRouteInMaps, type MapApp } from "@/lib/map-apps";
import type { RouteResponse } from "@/lib/types/api";

interface UseOpenRouteInMapsOptions {
  isPopupVisible: boolean;
  closePopup: () => void;
}

export function useOpenRouteInMaps({
  isPopupVisible,
  closePopup,
}: UseOpenRouteInMapsOptions) {
  const [locatingApp, setLocatingApp] = useState<MapApp | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const cancelOpening = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setLocatingApp(null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isPopupVisible) return cancelOpening;
    }, [isPopupVisible, cancelOpening]),
  );

  const openRoute = async (route: RouteResponse, app: MapApp) => {
    cancelOpening();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLocatingApp(MAP_APPS[app].needsLocation ? app : null);

    await openRouteInMaps(route, app, controller.signal);
    if (!controller.signal.aborted) closePopup();
  };

  return { locatingApp, openRoute, cancelOpening };
}
