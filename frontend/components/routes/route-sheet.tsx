import { useEffect, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomSheet, {
  BottomSheetScrollView,
  type BottomSheetBackgroundProps,
  type BottomSheetScrollViewMethods,
} from "@gorhom/bottom-sheet";
import Animated, {
  useAnimatedRef,
  type SharedValue,
} from "react-native-reanimated";
import { AddPlaceButton } from "@/components/routes/add-place-button";
import { DoneCard } from "@/components/routes/done-card";
import { OpenInMapsButton } from "@/components/routes/open-in-maps-button";
import { PathSummary } from "@/components/routes/path-summary";
import { StopDetails } from "@/components/routes/stop-details";
import { StopList } from "@/components/routes/stop-list";
import { SuggestionsButton } from "@/components/routes/suggestions-button";
import { TravelModeSwitch } from "@/components/routes/travel-mode-switch";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useProfile } from "@/hooks/useProfile";
import { MaterialIcons } from "@/lib/icons";
import { MAX_ROUTE_STOPS } from "@/lib/route-format";
import type {
  RouteResponse,
  RouteStopResponse,
  TravelMode,
} from "@/lib/types/api";

const COLLAPSED_HEIGHT = 108;
const MAX_SHARE = 0.6;

export interface RouteSheetProps {
  route: RouteResponse;
  animatedPosition: SharedValue<number>;
  onAddPlace?: () => void;
  onOpenInMaps?: () => void;
  onTravelModeChange?: (travelMode: TravelMode) => void;
  onRetryPath?: () => void;
  onEditCompletion?: () => void;
  selectedStopId?: number | null;
  onSelectStop?: (stopId: number | null) => void;
  onNavigateToStop?: (stop: RouteStopResponse) => void;
  onRemoveStop?: (stopId: number) => void;
  onReorderStops?: (stopIds: number[]) => void;
  onOpenSuggestions?: () => void;
  suggestionCount?: number;
  suggestionsView?: ReactNode;
  nextStopCard?: ReactNode;
  notice?: ReactNode;
}

export function RouteSheet({
  route,
  animatedPosition,
  onAddPlace,
  onOpenInMaps,
  onTravelModeChange,
  onRetryPath,
  onEditCompletion,
  selectedStopId,
  onSelectStop,
  onNavigateToStop,
  onRemoveStop,
  onReorderStops,
  onOpenSuggestions,
  suggestionCount,
  suggestionsView,
  nextStopCard,
  notice,
}: RouteSheetProps) {
  const scrollRef = useAnimatedRef<BottomSheetScrollViewMethods>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { data: profile } = useProfile();
  const isFull = route.stops.length >= MAX_ROUTE_STOPS;
  const selectedIndex = route.stops.findIndex(
    (stop) => stop.id === selectedStopId,
  );
  const selectedStop = route.stops[selectedIndex];
  const hasNextStopCard = Boolean(nextStopCard);

  useEffect(() => {
    if (hasNextStopCard) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [hasNextStopCard, scrollRef]);

  return (
    <BottomSheet
      index={1}
      snapPoints={[COLLAPSED_HEIGHT]}
      enableDynamicSizing
      maxDynamicContentSize={height * MAX_SHARE}
      animatedPosition={animatedPosition}
      handleComponent={SheetHandle}
      backgroundComponent={SheetBackground}
    >
      <BottomSheetScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          gap: 12,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 16,
        }}
      >
        {suggestionsView ? (
          suggestionsView
        ) : selectedStop ? (
          <StopDetails
            stop={selectedStop}
            number={selectedIndex + 1}
            onClose={() => onSelectStop?.(null)}
            onNavigate={
              onNavigateToStop
                ? () => onNavigateToStop(selectedStop)
                : undefined
            }
            removeAction={
              onRemoveStop ? (
                <Button
                  variant="destructive"
                  className="h-auto min-h-11 min-w-[30%] shrink grow rounded-xl px-2"
                  testID="stop-remove"
                  onPress={() => onRemoveStop(selectedStop.id)}
                >
                  <MaterialIcons
                    name="delete-outline"
                    size={18}
                    className="text-white"
                  />
                  <Text className="text-sm font-medium">Remove</Text>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {nextStopCard}
            {route.completion && (
              <DoneCard
                testID="route-done-card"
                completion={route.completion}
                myId={profile?.id}
                onPress={route.canEdit ? onEditCompletion : undefined}
              />
            )}
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <PathSummary
                  path={route.path}
                  stopCount={route.stops.length}
                  travelMode={route.travelMode}
                  onRetry={onRetryPath}
                />
              </View>
              <TravelModeSwitch
                testID="route-mode"
                value={route.travelMode}
                onValueChange={onTravelModeChange}
              />
            </View>

            <View className="h-px bg-on-surface-muted/25" />

            {route.stops.length > 0 && (
              <StopList
                stops={route.stops}
                myId={profile?.id}
                canReorder={route.canEdit && onReorderStops !== undefined}
                scrollableRef={scrollRef}
                onSelectStop={onSelectStop}
                onReorder={onReorderStops}
              />
            )}

            {(onAddPlace || onOpenSuggestions) && (
              <View className="flex-row flex-wrap gap-3">
                {onAddPlace && (
                  <AddPlaceButton
                    testID="route-add-place"
                    label="Add place"
                    isFull={isFull}
                    onPress={onAddPlace}
                    className="min-w-[45%] shrink grow"
                  />
                )}
                {onOpenSuggestions && (
                  <SuggestionsButton
                    testID="route-suggestions"
                    onPress={onOpenSuggestions}
                    count={suggestionCount}
                    className="min-w-[45%] shrink grow"
                  />
                )}
              </View>
            )}
            {route.stops.length > 0 && onOpenInMaps && (
              <OpenInMapsButton
                testID="route-open-in-maps"
                onPress={onOpenInMaps}
              />
            )}
            {notice}
          </>
        )}
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

function SheetHandle() {
  return (
    <View className="items-center pb-3 pt-2">
      <View className="h-1 w-10 rounded-sm bg-on-surface-muted/30" />
    </View>
  );
}

function SheetBackground({ style }: BottomSheetBackgroundProps) {
  return (
    <Animated.View
      pointerEvents="none"
      style={style}
      className="rounded-t-3xl bg-surface shadow-xl shadow-black/20 elevation-8"
    />
  );
}
