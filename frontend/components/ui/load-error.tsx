import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

export interface LoadErrorProps {
  message: string;
  onRetry: () => void;
  testID?: string;
}

export function LoadError({ message, onRetry, testID }: LoadErrorProps) {
  return (
    <View className="items-center gap-4">
      <Text className="text-center">{message}</Text>
      <Button testID={testID} onPress={onRetry}>
        <Text>Retry</Text>
      </Button>
    </View>
  );
}
