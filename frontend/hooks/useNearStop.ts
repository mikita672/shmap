import { useCallback, useState } from "react";
import { AppState, Platform } from "react-native";
import {
  LocationManager,
  type GeolocationPosition,
} from "@maplibre/maplibre-react-native";
import { useFocusEffect } from "expo-router";
import { getDistanceMeters } from "@/lib/distance";
import type { RouteStopResponse } from "@/lib/types/api";

const NEAR_METERS = 100;
const MAX_ACCURACY_METERS = 100;
const MAX_AGE_MS = 60_000;

export function useNearStop(stop: RouteStopResponse | undefined): boolean {
  const [nearStopId, setNearStopId] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!stop) return;
      let isListening = true;
      let expiry: ReturnType<typeof setTimeout> | undefined;

      const handlePosition = ({ coords, timestamp }: GeolocationPosition) => {
        clearTimeout(expiry);
        const timeLeft = getReadingTime(timestamp) + MAX_AGE_MS - Date.now();
        const isNear =
          timeLeft >= 0 &&
          coords.accuracy <= MAX_ACCURACY_METERS &&
          getDistanceMeters(coords, stop.place) <= NEAR_METERS;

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

function getReadingTime(timestamp: number) {
  const isInSeconds = Platform.OS === "ios";
  return isInSeconds ? timestamp * 1000 : timestamp;
}
