import type { ReactNode } from "react";
import { Modal } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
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
      <GestureHandlerRootView style={{ flex: 1 }}>
        {children}
        <AppToaster insideModal />
      </GestureHandlerRootView>
    </Modal>
  );
}
