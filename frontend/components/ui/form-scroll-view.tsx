import type { ComponentProps } from "react";
import { KeyboardAwareScrollView } from "@/lib/keyboard";
import { cn } from "@/lib/utils";

const SPACE_BELOW_FOCUSED_FIELD = 100;

export type FormScrollViewProps = ComponentProps<
  typeof KeyboardAwareScrollView
>;

export function FormScrollView({
  contentContainerClassName,
  ...props
}: FormScrollViewProps) {
  return (
    <KeyboardAwareScrollView
      bottomOffset={SPACE_BELOW_FOCUSED_FIELD}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={cn("flex-grow", contentContainerClassName)}
      {...props}
    />
  );
}
