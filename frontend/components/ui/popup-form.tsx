import { useRef, type ComponentRef, type ReactNode } from "react";
import {
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
} from "react-native";

const SPACE_BELOW_FOCUSED_FIELD = 24;

export interface PopupFormProps {
  footer: ReactNode;
  children: ReactNode;
}

export function PopupForm({ footer, children }: PopupFormProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const showFocusedField = ({ nativeEvent }: LayoutChangeEvent) => {
    const visibleHeight = nativeEvent.layout.height;
    const field = TextInput.State.currentlyFocusedInput();
    const content = scrollRef.current?.getInnerViewRef();
    if (!field || !content) return;

    field.measureLayout(content, (_x, top, _width, height) => {
      const bottom = top + height + SPACE_BELOW_FOCUSED_FIELD;
      scrollRef.current?.scrollTo({
        y: Math.max(0, Math.min(top, bottom - visibleHeight)),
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
