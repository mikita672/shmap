import { Pressable } from "react-native";
import { Text } from "@/components/ui/text";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface OpenInMapsButtonProps {
  onPress: () => void;
  className?: string;
  testID?: string;
}

export function OpenInMapsButton({
  onPress,
  className,
  testID,
}: OpenInMapsButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      className={cn(
        "h-11 flex-row items-center justify-center gap-2 rounded-xl border-[1.5px] border-primary px-4 active:opacity-70",
        className,
      )}
    >
      <MaterialIcons name="directions" size={20} className="text-card-muted" />
      <Text
        numberOfLines={1}
        className="shrink text-sm font-medium leading-4 text-card-muted dark:text-card-title"
      >
        Open in maps
      </Text>
    </Pressable>
  );
}
