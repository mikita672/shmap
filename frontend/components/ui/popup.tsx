import type { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView, useKeyboardState } from "@/lib/keyboard";
import { cn } from "@/lib/utils";

const CARD_LAYOUT = LinearTransition.duration(200);
const EDGE_GAP = 8;

export interface PopupProps {
  visible: boolean;
  onClose: () => void;
  fitScreen?: boolean;
  className?: string;
  testID?: string;
  children: ReactNode;
}

export function Popup({
  visible,
  onClose,
  fitScreen = false,
  className,
  testID,
  children,
}: PopupProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1">
        <Pressable
          testID={testID ? `${testID}-backdrop` : undefined}
          className="absolute inset-0 bg-black/60"
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />

        <KeyboardAvoidingView
          behavior="padding"
          pointerEvents="box-none"
          className="flex-1 items-center justify-center px-6"
        >
          {fitScreen && <EdgeSpace edge="top" />}
          <Animated.View
            testID={testID}
            accessibilityViewIsModal
            layout={CARD_LAYOUT}
            className={cn(
              "w-full max-w-[344px] overflow-hidden rounded-[32px] bg-card",
              fitScreen && "shrink",
              className,
            )}
          >
            {children}
          </Animated.View>
          {fitScreen && <EdgeSpace edge="bottom" />}
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function EdgeSpace({ edge }: { edge: "top" | "bottom" }) {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  const inset = edge === "bottom" && keyboardVisible ? 0 : insets[edge];

  return (
    <View
      pointerEvents="none"
      className="flex-1"
      style={{ minHeight: inset + EDGE_GAP }}
    />
  );
}
