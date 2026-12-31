import React, { useEffect, useCallback, type ReactNode } from "react";
import { View } from "react-native";

import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@/lib/icons";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { CopyPlaceButton, SharePlaceButton } from "@/components/place-actions";
import {
  PlaceAddress,
  PlaceCategoryIcon,
  PlaceCloseButton,
  PlaceHeader,
} from "@/components/place-info";
import type { PlaceDetails } from "@/lib/api/geocoding";

function DragHandle() {
  return (
    <View className="items-center pt-2 pb-1">
      <View className="w-10 h-1 rounded-full bg-on-surface-muted/30" />
    </View>
  );
}

function SkeletonBlock({ className }: { className?: string }) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 700 }),
        withTiming(1, { duration: 700 }),
      ),
      -1,
    );
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={style}
      className={`bg-on-surface-muted/20 rounded-lg ${className ?? ""}`}
    />
  );
}

function LoadingSkeleton() {
  return (
    <View className="px-5 pb-4 pt-2 gap-3">
      <View className="flex-row items-center gap-3">
        <SkeletonBlock className="w-10 h-10 rounded-full" />
        <View className="flex-1 gap-2">
          <SkeletonBlock className="h-5 w-3/4" />
          <SkeletonBlock className="h-3 w-1/3" />
        </View>
      </View>
      <Separator />

      <SkeletonBlock className="h-4 w-full" />
      <SkeletonBlock className="h-4 w-2/3" />
      <Separator />
      <View className="flex-row gap-3">
        <SkeletonBlock className="flex-1 h-10 rounded-xl" />
        <SkeletonBlock className="flex-1 h-10 rounded-xl" />
      </View>
    </View>
  );
}

function ErrorState({
  onClose,
  onRetry,
}: {
  onClose: () => void;
  onRetry: () => void;
}) {
  return (
    <View className="px-5 pb-6 pt-2 items-center gap-4">
      <Ionicons
        name="alert-circle-outline"
        size={36}
        className="text-card-danger"
      />
      <Text className="text-on-surface-muted text-sm text-center">
        Could not load place details.{"\n"}Check your connection and try again.
      </Text>
      <Button variant="surface-outline" testID="place-retry" onPress={onRetry}>
        <Text>Retry</Text>
      </Button>
      <View className="absolute right-5 top-1">
        <PlaceCloseButton onClose={onClose} />
      </View>
    </View>
  );
}

function PlaceContent({
  place,
  onClose,
  renderActions,
  renderPrimaryAction,
}: {
  place: PlaceDetails;
  onClose: () => void;
  renderActions: (place: PlaceDetails) => ReactNode;
  renderPrimaryAction?: (place: PlaceDetails) => ReactNode;
}) {
  return (
    <View className="px-5 pb-4 pt-1 gap-3">
      <PlaceHeader
        place={place}
        leading={<PlaceCategoryIcon place={place} />}
        onClose={onClose}
      />

      <Separator />

      <PlaceAddress place={place} />

      <Separator />

      {renderPrimaryAction?.(place)}

      <View className="flex-row flex-wrap gap-3">{renderActions(place)}</View>
    </View>
  );
}

function defaultActions(place: PlaceDetails) {
  return (
    <>
      <CopyPlaceButton place={place} />
      <SharePlaceButton place={place} />
    </>
  );
}

export interface PlaceDetailsSheetProps {
  visible: boolean;
  place: PlaceDetails | null;
  isLoading: boolean;
  isError: boolean;
  onClose: () => void;
  onRetry: () => void;
  renderActions?: (place: PlaceDetails) => ReactNode;
  renderPrimaryAction?: (place: PlaceDetails) => ReactNode;
  opensExpanded?: boolean;
  animatedBottomOffset?: import("react-native-reanimated").SharedValue<number>;
}

const MINIMIZED_HEIGHT = 140;
const springConfig = { damping: 20, stiffness: 200, mass: 0.8 };

const getMinimizedY = (h: number) => {
  "worklet";
  return Math.max(0, h - MINIMIZED_HEIGHT);
};

const getRestingY = (h: number, isFullyOpen: boolean) => {
  "worklet";
  return isFullyOpen ? 0 : getMinimizedY(h);
};

export function PlaceDetailsSheet({
  visible,
  place,
  isLoading,
  isError,
  onClose,
  onRetry,
  renderActions = defaultActions,
  renderPrimaryAction,
  opensExpanded = false,
  animatedBottomOffset,
}: PlaceDetailsSheetProps) {
  const insets = useSafeAreaInsets();
  const showsSkeleton = isLoading && !place;
  const showsError = isError && !showsSkeleton;

  const sheetHeight = useSharedValue(0);
  const translateY = useSharedValue(1000);
  const contextY = useSharedValue(0);
  const isExpanded = useSharedValue(opensExpanded);
  const isDragging = useSharedValue(false);

  const snapTo = useCallback(
    (destination: number) => {
      "worklet";
      translateY.set(withSpring(destination, springConfig));
    },
    [translateY],
  );

  useAnimatedReaction(
    () => {
      return {
        h: sheetHeight.value,
        y: translateY.value,
        opensForError: visible && showsError,
      };
    },
    (curr, prev) => {
      const visibleHeight = Math.max(0, curr.h - curr.y);
      if (animatedBottomOffset) {
        animatedBottomOffset.set(visibleHeight);
      }

      if (
        visible &&
        !isDragging.value &&
        prev &&
        curr.h > 0 &&
        prev.h > 0 &&
        (curr.h !== prev.h || curr.opensForError !== prev.opensForError)
      ) {
        snapTo(getRestingY(curr.h, showsError || isExpanded.value));
      }
    },
  );

  useEffect(() => {
    if (visible) {
      isExpanded.set(opensExpanded);
      if (sheetHeight.get() > 0) {
        snapTo(getRestingY(sheetHeight.get(), opensExpanded));
      }
    } else {
      const h = sheetHeight.get() > 0 ? sheetHeight.get() : 1000;
      translateY.set(withTiming(h, { duration: 250 }));
    }
  }, [visible, opensExpanded, isExpanded, sheetHeight, snapTo, translateY]);

  const gesture = Gesture.Pan()
    .onStart(() => {
      isDragging.set(true);
      contextY.set(translateY.value);
    })
    .onUpdate((event) => {
      const lowestY = getRestingY(sheetHeight.value, showsError);
      const newY = contextY.value + event.translationY;

      if (newY > lowestY) {
        const overscroll = newY - lowestY;
        const frictionY = lowestY + overscroll * 0.2;
        translateY.set(Math.max(0, frictionY));
      } else {
        translateY.set(Math.max(0, newY));
      }
    })
    .onEnd((event) => {
      const projectedY = translateY.value + event.velocityY * 0.2;
      const endsExpanded = projectedY < getMinimizedY(sheetHeight.value) / 2;

      isDragging.set(false);
      if (!showsError) {
        isExpanded.set(endsExpanded);
      }
      snapTo(getRestingY(sheetHeight.value, showsError || endsExpanded));
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          sheetStyle,
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
          },
        ]}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          const isFirstMeasure = sheetHeight.value === 0;
          sheetHeight.set(h);

          if (isFirstMeasure) {
            if (visible) {
              translateY.set(h);
              snapTo(getRestingY(h, showsError || opensExpanded));
            } else {
              translateY.set(h);
            }
          }
        }}
      >
        <View
          className="bg-surface rounded-t-3xl shadow-xl shadow-black/20 elevation-8"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <DragHandle />

          {showsSkeleton ? (
            <LoadingSkeleton />
          ) : showsError ? (
            <ErrorState onClose={onClose} onRetry={onRetry} />
          ) : place ? (
            <PlaceContent
              place={place}
              onClose={onClose}
              renderActions={renderActions}
              renderPrimaryAction={renderPrimaryAction}
            />
          ) : null}
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
