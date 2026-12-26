import { useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, TextInput, View } from "react-native";

const SPACE_ABOVE_FOCUSED_FIELD = 40;

export interface PopupFormProps {
  footer: ReactNode;
  children: ReactNode;
}

export function PopupForm({ footer, children }: PopupFormProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const showFocusedField = () => {
    const field = TextInput.State.currentlyFocusedInput();
    const content = scrollRef.current?.getInnerViewRef();
    if (!field || !content) return;

    field.measureLayout(content, (_x, top) => {
      scrollRef.current?.scrollTo({
        y: top - SPACE_ABOVE_FOCUSED_FIELD,
        animated: false,
      });
    });
  };

  return (
    <View className="w-full shrink">
      <ScrollView
        ref={scrollRef}
        onLayout={showFocusedField}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        contentContainerClassName="items-center px-6 pb-3 pt-8"
      >
        {children}
      </ScrollView>
      <View className="gap-2 px-6 pb-6 pt-3">{footer}</View>
    </View>
  );
}
