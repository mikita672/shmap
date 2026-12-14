import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { Text } from "@/components/ui/text";
import { VerifiedTick } from "@/components/ui/verified-tick";

export interface VerifiedPopupProps {
  visible: boolean;
  fullName: string;
  onClose: () => void;
}

export function VerifiedPopup({
  visible,
  fullName,
  onClose,
}: VerifiedPopupProps) {
  return (
    <Popup testID="verified-popup" visible={visible} onClose={onClose}>
      <View className="items-center px-6 pt-8 pb-6">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-action">
          <VerifiedTick size={32} />
        </View>

        <View className="w-full items-center gap-2 pt-4 pb-6">
          <Text className="text-card-title text-[22px] text-center">
            Verified account
          </Text>
          <Text className="text-card-muted text-sm leading-5 text-center">
            Shmap confirmed that this account belongs to {fullName}
          </Text>
        </View>

        <Button
          variant="secondary"
          size="xl"
          className="w-full"
          testID="verified-popup-close"
          onPress={onClose}
        >
          <Text>Close</Text>
        </Button>
      </View>
    </Popup>
  );
}
