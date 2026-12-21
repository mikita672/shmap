import { View } from "react-native";
import { MapImageCredit } from "@/components/map/map-image-credit";
import { useStaticMap } from "@/hooks/useStaticMap";
import "@/lib/maplibre-log-filter";
import { Ionicons, MaterialIcons } from "@/lib/icons";
import { Image } from "@/lib/image";
import { cn } from "@/lib/utils";

const PIN_TIP = 22 / 24;

export interface MapPreviewProps {
  latitude: number;
  longitude: number;
  width: number;
  height: number;
  pinSize?: number;
  className?: string;
  iconClassName?: string;
}

export function MapPreview({
  latitude,
  longitude,
  width,
  height,
  pinSize = 36,
  className,
  iconClassName = "text-on-surface-muted",
}: MapPreviewProps) {
  const { data: uri, isError } = useStaticMap({
    latitude,
    longitude,
    width,
    height,
  });

  return (
    <View
      style={{ width, height }}
      className={cn(
        "items-center justify-center overflow-hidden bg-on-surface-muted/20",
        className,
      )}
      accessibilityRole="image"
      accessibilityLabel="Map preview"
    >
      {uri ? (
        <>
          <Image
            source={{ uri }}
            style={{ width, height }}
            contentFit="cover"
            transition={150}
          />
          <MaterialIcons
            name="location-on"
            size={pinSize}
            className="absolute text-brand"
            style={{
              top: height / 2 - pinSize * PIN_TIP,
              left: width / 2 - pinSize / 2,
            }}
          />
          <MapImageCredit />
        </>
      ) : isError ? (
        <Ionicons name="map-outline" size={pinSize} className={iconClassName} />
      ) : null}
    </View>
  );
}
