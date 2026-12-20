import type { ComponentProps } from "react";
import { KeyboardAwareScrollView } from "@/lib/keyboard";
import { cn } from "@/lib/utils";

const GAP_ABOVE_KEYBOARD = 24;

export type FormScrollViewProps = ComponentProps<
  typeof KeyboardAwareScrollView
>;

export function FormScrollView({
  contentContainerClassName,
  ...props
}: FormScrollViewProps) {
  return (
    <KeyboardAwareScrollView
      mode="layout"
      bottomOffset={GAP_ABOVE_KEYBOARD}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={cn("flex-grow", contentContainerClassName)}
      {...props}
    />
  );
}
