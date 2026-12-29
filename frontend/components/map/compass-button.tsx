import type { RefObject } from "react";
import { Animated, Pressable, useWindowDimensions } from "react-native";
import type {
  CameraRef,
  MapRef,
  ViewPadding,
} from "@maplibre/maplibre-react-native";
import { Ionicons } from "@/lib/icons";
import { getVisibleCenter } from "@/lib/map-camera";

export interface CompassButtonProps {
  cameraRef: RefObject<CameraRef | null>;
  mapRef: RefObject<MapRef | null>;
  bearing: Animated.Value;
  getPadding?: () => ViewPadding;
  onPress?: () => void;
  testID?: string;
}

export function CompassButton({
  cameraRef,
  mapRef,
  bearing,
  getPadding,
  onPress,
  testID,
}: CompassButtonProps) {
  const { width, height } = useWindowDimensions();

  const handlePress = async () => {
    onPress?.();
    if (cameraRef.current && mapRef.current) {
      const padding = getPadding?.();
      const center = padding
        ? await mapRef.current.unproject(
            getVisibleCenter(padding, width, height),
          )
        : await mapRef.current.getCenter();
      cameraRef.current.easeTo({
        center,
        bearing: 0,
        padding,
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
