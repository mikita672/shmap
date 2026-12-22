import { useRef } from "react";
import { View } from "react-native";
import { RoutePin } from "@/components/routes/route-pin";
import { Button } from "@/components/ui/button";
import { PillButton } from "@/components/ui/pill-button";
import { Text } from "@/components/ui/text";
import { MaterialIcons } from "@/lib/icons";
import { formatStopPosition } from "@/lib/route-format";
import type { NextStop } from "@/lib/route-progress";
import { cn } from "@/lib/utils";

const NEARBY_TEXT = "Looks like you're here";
const LAST_TEXT = "That was the last stop";
const PILL_CLASS_NAME = "min-w-[30%] shrink grow";
const DOUBLE_TAP_MS = 500;

export interface NextStopCardProps {
  nextStop: NextStop | null;
  stopCount: number;
  isNearby?: boolean;
  onNavigate?: () => void;
  onArrive: () => void;
  onSkip: () => void;
  onFinish?: () => void;
  onEnd: () => void;
}

export function NextStopCard({
  nextStop,
  stopCount,
  isNearby = false,
  onNavigate,
  onArrive,
  onSkip,
  onFinish,
  onEnd,
}: NextStopCardProps) {
  const lastTapAt = useRef(-DOUBLE_TAP_MS);

  const handleTap = (action: () => void) => {
    const now = performance.now();
    if (now - lastTapAt.current < DOUBLE_TAP_MS) return;
    lastTapAt.current = now;
    action();
  };

  return (
    <View
      testID="next-stop-card"
      className="gap-3 rounded-[20px] bg-action p-4"
    >
      <View className="flex-row items-center gap-3">
        <View
          accessible
          accessibilityLabel={getLabel(nextStop, stopCount, isNearby)}
          accessibilityLiveRegion="polite"
          className={cn(
            "min-w-0 flex-1 flex-row items-center",
            nextStop ? "gap-3" : "gap-2",
          )}
        >
          {nextStop ? (
            <>
              <RoutePin number={nextStop.number} selected />
              <View className="min-w-0 flex-1">
                {isNearby ? (
                  <View className="flex-row items-center gap-1">
                    <MaterialIcons
                      name="location-on"
                      size={16}
                      className="text-secondary"
                    />
                    <Text className="shrink text-[13px] font-medium leading-4 text-secondary">
                      {NEARBY_TEXT}
                    </Text>
                  </View>
                ) : (
                  <Text className="text-[13px] leading-4 text-secondary">
                    Next: {formatStopPosition(nextStop.number, stopCount)}
                  </Text>
                )}
                <Text
                  numberOfLines={1}
                  className="text-base font-medium leading-6 text-action-foreground"
                >
                  {nextStop.stop.place.name}
                </Text>
              </View>
            </>
          ) : (
            <>
              <MaterialIcons
                name="check-circle"
                size={24}
                className="text-secondary"
              />
              <Text className="flex-1 text-base font-medium leading-6 text-action-foreground">
                {LAST_TEXT}
              </Text>
            </>
          )}
        </View>

        <Button
          variant="ghost"
          size="icon"
          className="-my-2.5 -mr-3 h-11 w-11 shrink-0"
          testID="next-stop-end"
          onPress={onEnd}
          accessibilityLabel="End stop by stop"
        >
          <MaterialIcons name="close" size={20} className="text-secondary" />
        </Button>
      </View>

      {nextStop ? (
        <View className="flex-row flex-wrap gap-2">
          {onNavigate && (
            <PillButton
              testID="next-stop-navigate"
              label="Navigate"
              variant={isNearby ? "tonal" : "filled"}
              className={PILL_CLASS_NAME}
              onPress={onNavigate}
            />
          )}
          <PillButton
            testID="next-stop-here"
            label="I'm here"
            variant={isNearby ? "filled" : "tonal"}
            className={PILL_CLASS_NAME}
            onPress={() => handleTap(onArrive)}
          />
          <PillButton
            testID="next-stop-skip"
            label="Skip"
            variant="tonal"
            className={PILL_CLASS_NAME}
            onPress={() => handleTap(onSkip)}
          />
        </View>
      ) : (
        onFinish && (
          <PillButton
            testID="next-stop-done"
            label="Mark route as done"
            onPress={() => handleTap(onFinish)}
          />
        )
      )}
    </View>
  );
}

function getLabel(
  nextStop: NextStop | null,
  stopCount: number,
  isNearby: boolean,
) {
  if (!nextStop) return LAST_TEXT;

  const position = formatStopPosition(nextStop.number, stopCount);
  const status = isNearby ? `${NEARBY_TEXT}, ${position}` : `Next: ${position}`;
  return `${status}, ${nextStop.stop.place.name}`;
}
