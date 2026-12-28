import { usePrefetchQuery } from "@tanstack/react-query";
import { enableFreeze } from "react-native-screens";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
} from "expo-router";

import { StatusBar } from "expo-status-bar";
import {
  configureReanimatedLogger,
  ReanimatedLogLevel,
} from "react-native-reanimated";
import "../global.css";
import { PortalHost } from "@rn-primitives/portal";
import { LogBox, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppToaster } from "@/components/ui/app-toaster";
import { useAuth } from "@/hooks/useAuth";
import { useChatEvents } from "@/hooks/useChatEvents";
import { mapSupportQueryOptions } from "@/hooks/useMapSupport";
import { useNotificationTap } from "@/hooks/useNotificationTap";
import { usePushRegistration } from "@/hooks/usePushRegistration";
import { setUpNotificationHandler } from "@/lib/notifications";
import { AuthProvider } from "@/providers/AuthProvider";
import { ThemeProvider as AppThemeProvider } from "@/providers/ThemeProvider";
import { LogManager } from "@maplibre/maplibre-react-native";
import { useTheme } from "@/hooks/useTheme";

LogManager.onLog((log) => {
  const { message, tag } = log;
  if (
    tag === "Mbgl-LocationComponent" &&
    message.includes("Failed to obtain last location update")
  ) {
    return true;
  }
  return false;
});

configureReanimatedLogger({ level: ReanimatedLogLevel.warn, strict: false });
enableFreeze(true);
if (process.env.EXPO_PUBLIC_E2E === "1") {
  LogBox.ignoreAllLogs();
}
setUpNotificationHandler();

function RootNavigator() {
  const { isDark } = useTheme();
  const { isAuthenticated, isLoading } = useAuth();
  useChatEvents();
  usePushRegistration();
  useNotificationTap();
  usePrefetchQuery(mapSupportQueryOptions);

  if (isLoading) {
    return null;
  }

  return (
    <View className={`flex-1 ${isDark ? "dark" : ""}`}>
      <NavigationThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={isAuthenticated} redirectTo="(auth)">
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="profile" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="blocked-users" />
            <Stack.Screen name="map-data" />
            <Stack.Screen name="edit-profile" />
            <Stack.Screen name="change-password" />
            <Stack.Screen name="user/[username]/index" />
            <Stack.Screen name="user/[username]/friends" />
            <Stack.Screen name="user/[username]/mutual-friends" />
            <Stack.Screen name="user/[username]/routes" />
            <Stack.Screen name="chat/[chatId]/index" />
            <Stack.Screen name="chat/[chatId]/info" />
            <Stack.Screen name="chat/[chatId]/add-members" />
            <Stack.Screen name="chat/[chatId]/pick-place" />
            <Stack.Screen name="chat/[chatId]/place" />
            <Stack.Screen name="chat/[chatId]/routes" />
            <Stack.Screen name="new-group/index" />
            <Stack.Screen name="new-group/details" />
            <Stack.Screen name="add-to-group/[userId]" />
            <Stack.Screen name="send-place" />
            <Stack.Screen name="route/[routeId]/index" />
            <Stack.Screen name="route/[routeId]/add-stop" />
            <Stack.Screen name="route/[routeId]/done" />
            <Stack.Screen
              name="scan"
              options={{ presentation: "fullScreenModal" }}
            />
          </Stack.Protected>

          <Stack.Protected guard={!isAuthenticated} redirectTo="(tabs)">
            <Stack.Screen name="(auth)" />
          </Stack.Protected>

          <Stack.Screen name="u/[username]" />
        </Stack>
        <StatusBar style={isDark ? "light" : "dark"} />
        <PortalHost />
        <AppToaster />
      </NavigationThemeProvider>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardProvider>
          <AppThemeProvider>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </AppThemeProvider>
        </KeyboardProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
