import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import {
  type GeolocationPosition,
  LocationManager,
} from "@maplibre/maplibre-react-native";
import { Ionicons } from "@/lib/icons";

export interface MyLocationButtonProps {
  onPress: () => Promise<void>;
  testID?: string;
}

export function MyLocationButton({ onPress, testID }: MyLocationButtonProps) {
  const [isReady, setIsReady] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const isBusy = !isReady || isMoving;

  useEffect(() => {
    let isMounted = true;

    LocationManager.getCurrentPosition()
      .then((position) => {
        if (isMounted && position) {
          setIsReady(true);
        }
      })
      .catch((error) => {
        console.warn("Failed to get initial position:", error);
      })
      .finally(() => {
        if (isMounted) {
          setIsReady(true);
        }
      });

    const listener = (position: GeolocationPosition) => {
      if (isMounted && position) {
        setIsReady(true);
      }
    };

    LocationManager.addListener(listener);

    return () => {
      isMounted = false;
      LocationManager.removeListener(listener);
    };
  }, []);

  const handlePress = async () => {
    if (isBusy) return;
    try {
      setIsMoving(true);
      await onPress();
    } catch (error) {
      console.warn("Failed to get current position:", error);
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      disabled={isBusy}
      className="bg-tab-bubble active:opacity-70 w-11 h-11 rounded-full items-center justify-center shadow-sm shadow-black/10 elevation-3"
      accessibilityLabel="Go to my location"
      accessibilityRole="button"
    >
      {isBusy ? (
        <ActivityIndicator size="small" className="text-tab-icon-active" />
      ) : (
        <Ionicons
          name="navigate-outline"
          size={22}
          className="text-tab-icon-active"
        />
      )}
    </Pressable>
  );
}
