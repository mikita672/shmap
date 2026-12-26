import type { ReactNode } from "react";
import { Modal } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { AppToaster } from "@/components/ui/app-toaster";

export interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function AppModal({ visible, onClose, children }: AppModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <LayoutAnimationConfig skipExiting>
        <GestureHandlerRootView style={{ flex: 1 }}>
          {children}
          <AppToaster insideModal />
        </GestureHandlerRootView>
      </LayoutAnimationConfig>
    </Modal>
  );
}
