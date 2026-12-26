import type { ReactNode } from "react";
import { Modal } from "react-native";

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
      {children}
    </Modal>
  );
}
