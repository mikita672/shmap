import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Toaster } from "sonner-native";

const SPACE_FOR_HEADER = 80;
const MIN_TOP = 112;

export interface AppToasterProps {
  insideModal?: boolean;
}

export function AppToaster({ insideModal = false }: AppToasterProps) {
  const insets = useSafeAreaInsets();

  return (
    <Toaster
      position="top-center"
      offset={Math.max(insets.top + SPACE_FOR_HEADER, MIN_TOP)}
      positionerStyle={{ bottom: 0 }}
      visibleToasts={1}
      fullWindowOverlay={!insideModal}
    />
  );
}
