import type { RefObject } from "react";
import { Animated, Pressable } from "react-native";
import type { CameraRef, MapRef } from "@maplibre/maplibre-react-native";
import { Ionicons } from "@/lib/icons";

export interface CompassButtonProps {
  cameraRef: RefObject<CameraRef | null>;
  mapRef: RefObject<MapRef | null>;
  bearing: Animated.Value;
  onPress?: () => void;
  testID?: string;
}

export function CompassButton({
  cameraRef,
  mapRef,
  bearing,
  onPress,
  testID,
}: CompassButtonProps) {
  const handlePress = async () => {
    onPress?.();
    if (cameraRef.current && mapRef.current) {
      const center = await mapRef.current.getCenter();
      cameraRef.current.easeTo({
        center,
        bearing: 0,
        duration: 400,
      });
    }
  };

  const rotate = bearing.interpolate({
    inputRange: [0, 360],
    outputRange: ["-45deg", "-405deg"],
  });

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      className="bg-tab-bubble active:opacity-70 w-11 h-11 rounded-full items-center justify-center shadow-sm shadow-black/10 elevation-3"
      accessibilityLabel="Reset compass to north"
      accessibilityRole="button"
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons
          name="compass-outline"
          size={24}
          className="text-tab-icon-active"
        />
      </Animated.View>
    </Pressable>
  );
}
