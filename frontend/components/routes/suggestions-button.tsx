import { Pressable } from "react-native";
import { Text } from "@/components/ui/text";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface SuggestionsButtonProps {
  onPress: () => void;
  count?: number;
  className?: string;
  testID?: string;
}

export function SuggestionsButton({
  onPress,
  count,
  className,
  testID,
}: SuggestionsButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      className={cn(
        "min-h-11 flex-row items-center justify-center gap-2 rounded-xl bg-action px-4 py-2 active:opacity-80 dark:bg-on-surface/15",
        className,
      )}
    >
      <MaterialIcons
        name="auto-awesome"
        size={18}
        className="text-action-foreground dark:text-on-surface"
      />
      <Text
        numberOfLines={2}
        className="shrink text-center text-sm font-medium leading-4 text-action-foreground dark:text-on-surface"
      >
        {count ? `Suggestions · ${count}` : "Suggestions"}
      </Text>
    </Pressable>
  );
}
