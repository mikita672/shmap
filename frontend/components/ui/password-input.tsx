import * as React from "react";
import { Pressable, View } from "react-native";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "secureTextEntry"
> & {
  error?: string;
  invalid?: boolean;
  containerClassName?: string;
};

function PasswordInput({
  error,
  invalid = false,
  className,
  containerClassName,
  testID,
  ...props
}: PasswordInputProps) {
  const [isVisible, setIsVisible] = React.useState(false);
  const isInvalid = invalid || Boolean(error);
  const isLocked = props.editable === false;

  return (
    <View className={cn("w-full gap-1.5", containerClassName)}>
      <View className="relative w-full justify-center">
        <Input
          secureTextEntry={!isVisible}
          autoCapitalize="none"
          autoCorrect={false}
          testID={testID}
          aria-invalid={isInvalid}
          className={cn(
            "h-14 rounded-full pl-7 pr-14 sm:h-14",
            isInvalid && "border-destructive border-2",
            className,
          )}
          {...props}
        />
        <Pressable
          testID={testID ? `${testID}-toggle` : undefined}
          onPress={() => setIsVisible((visible) => !visible)}
          disabled={isLocked}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={isVisible ? "Hide password" : "Show password"}
          className={cn(
            "absolute right-4 active:opacity-60",
            isLocked && "opacity-50",
          )}
        >
          <MaterialIcons
            name={isVisible ? "visibility-off" : "visibility"}
            size={24}
            className="text-on-surface-muted"
          />
        </Pressable>
      </View>

      {error ? (
        <Text
          className="px-7 text-destructive text-xs"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export { PasswordInput };
export type { PasswordInputProps };
