import { View } from "react-native";
import { MapImageCredit } from "@/components/map/map-image-credit";
import { useStaticRouteMap } from "@/hooks/useStaticRouteMap";
import "@/lib/maplibre-log-filter";
import { Ionicons } from "@/lib/icons";
import { Image } from "@/lib/image";
import type { RouteMapShape } from "@/lib/route-map-image";
import { cn } from "@/lib/utils";

const ICON_SIZE = 36;

export interface RouteMapPlaceholderProps {
  width: number;
  height: number;
  showIcon?: boolean;
  className?: string;
  iconClassName?: string;
}

export function RouteMapPlaceholder({
  width,
  height,
  showIcon = false,
  className,
  iconClassName = "text-on-surface-muted",
}: RouteMapPlaceholderProps) {
  return (
    <View
      style={{ width, height }}
      className={cn(
        "items-center justify-center overflow-hidden bg-on-surface-muted/20",
        className,
      )}
    >
      {showIcon ? (
        <Ionicons
          name="map-outline"
          size={ICON_SIZE}
          className={iconClassName}
        />
      ) : null}
    </View>
  );
}

export interface RouteMapPreviewProps {
  route: RouteMapShape;
  width: number;
  height: number;
  className?: string;
  iconClassName?: string;
}

export function RouteMapPreview({
  route,
  width,
  height,
  className,
  iconClassName,
}: RouteMapPreviewProps) {
  const { data: uri, isError } = useStaticRouteMap({ route, width, height });

  if (!uri) {
    return (
      <RouteMapPlaceholder
        width={width}
        height={height}
        showIcon={isError}
        className={className}
        iconClassName={iconClassName}
      />
    );
  }

  return (
    <View
      style={{ width, height }}
      className={cn("overflow-hidden", className)}
      accessibilityRole="image"
      accessibilityLabel="Route map preview"
    >
      <Image
        source={{ uri }}
        style={{ width, height }}
        contentFit="cover"
        transition={150}
      />
      <MapImageCredit />
    </View>
  );
}
