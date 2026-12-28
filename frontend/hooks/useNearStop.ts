import { useCallback, useState } from "react";
import { AppState } from "react-native";
import {
  LocationManager,
  type GeolocationPosition,
} from "@maplibre/maplibre-react-native";
import { useFocusEffect } from "expo-router";
import { getFreshTimeLeft } from "@/lib/current-location";
import { getDistanceMeters } from "@/lib/distance";
import type { RouteStopResponse } from "@/lib/types/api";

const NEAR_METERS = 100;

export function useNearStop(stop: RouteStopResponse | undefined): boolean {
  const [nearStopId, setNearStopId] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!stop) return;
      let isListening = true;
      let expiry: ReturnType<typeof setTimeout> | undefined;

      const handlePosition = (position: GeolocationPosition) => {
        clearTimeout(expiry);
        const timeLeft = getFreshTimeLeft(position);
        const isNear =
          timeLeft > 0 &&
          getDistanceMeters(position.coords, stop.place) <= NEAR_METERS;

        setNearStopId(isNear ? stop.id : null);
        if (isNear) expiry = setTimeout(() => setNearStopId(null), timeLeft);
      };

      const readLastKnown = async () => {
        const position = await LocationManager.getCurrentPosition();
        if (isListening && position) handlePosition(position);
      };

      LocationManager.addListener(handlePosition);
      const subscription = AppState.addEventListener("change", (status) => {
        if (status === "active") void readLastKnown();
      });

      return () => {
        isListening = false;
        clearTimeout(expiry);
        subscription.remove();
        LocationManager.removeListener(handlePosition);
        setNearStopId(null);
      };
    }, [stop]),
  );

  return stop !== undefined && nearStopId === stop.id;
}
