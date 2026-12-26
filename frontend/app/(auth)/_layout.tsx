import { useEffect } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/hooks/useAuth";

export default function AuthLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { pendingRedirect, clearPendingRedirect } = useAuth();

  useEffect(() => {
    if (!pendingRedirect) return;
    router.push(pendingRedirect);
    clearPendingRedirect();
  }, [router, pendingRedirect, clearPendingRedirect]);

  return (
    <View className="flex-1">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="passwordReset" />
      </Stack>
      <View
        pointerEvents="none"
        className="absolute inset-x-0 top-0 bg-background"
        style={{ height: insets.top }}
      />
    </View>
  );
}
