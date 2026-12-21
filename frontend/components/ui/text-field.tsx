import * as React from "react";
import { View } from "react-native";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type TextFieldSurface = "page" | "card";

const SURFACE_CLASSES: Record<
  TextFieldSurface,
  { muted: string; input: string; error: string; errorBorder: string }
> = {
  page: {
    muted: "text-secondary",
    input: "",
    error: "text-error",
    errorBorder: "border-error border-2",
  },
  card: {
    muted: "text-card-muted",
    input:
      "bg-action shadow-none dark:bg-action/15 dark:placeholder:text-on-surface",
    error: "text-card-danger",
    errorBorder: "border-card-danger border-2",
  },
};

type TextFieldProps = React.ComponentProps<typeof Input> & {
  label: string;
  surface?: TextFieldSurface;
  error?: string;
  showCount?: boolean;
  containerClassName?: string;
};

function TextField({
  label,
  surface = "page",
  error,
  showCount = false,
  multiline,
  maxLength,
  value,
  className,
  containerClassName,
  ...props
}: TextFieldProps) {
  const hasCounter = showCount && maxLength !== undefined;
  const classes = SURFACE_CLASSES[surface];

  return (
    <View className={cn("gap-1.5", containerClassName)}>
      <Text
        className={cn("text-sm leading-5 tracking-[0.5px] pl-7", classes.muted)}
      >
        {label}
      </Text>

      <Input
        accessibilityLabel={label}
        aria-invalid={Boolean(error)}
        multiline={multiline}
        maxLength={maxLength}
        value={value}
        textAlignVertical={multiline ? "top" : "center"}
        className={cn(
          multiline
            ? "h-28 sm:h-28 rounded-3xl px-6 py-4"
            : "h-14 sm:h-14 rounded-full px-7 py-0",
          "tracking-[0.5px]",
          classes.input,
          error && classes.errorBorder,
          className,
        )}
        {...props}
      />

      {error || hasCounter ? (
        <View className="flex-row justify-between gap-3 px-7">
          <Text
            className={cn("flex-1 text-xs", classes.error)}
            accessibilityLiveRegion="polite"
          >
            {error ?? ""}
          </Text>
          {hasCounter ? (
            <Text className={cn("text-xs", classes.muted)}>
              {value?.length ?? 0}/{maxLength}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export { TextField };
export type { TextFieldProps };
