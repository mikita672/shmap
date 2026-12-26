import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";
import { getOpenChatId } from "@/lib/open-chat";
import { enqueuePermissionRequest } from "@/lib/permission-queue";
import { normalizeUsername } from "@/lib/user-identifiers";
import { isValidUsername } from "@/lib/validation/profile";

export const MESSAGES_CHANNEL_ID = "messages";
export const FRIENDS_CHANNEL_ID = "friends";

const PERMISSION_ASKED_KEY = "notification-permission-asked";

async function ensureChannels() {
  if (Platform.OS !== "android") {
    return;
  }
  await Notifications.setNotificationChannelAsync(MESSAGES_CHANNEL_ID, {
    name: "Messages",
    importance: AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync(FRIENDS_CHANNEL_ID, {
    name: "Friends",
    importance: AndroidImportance.DEFAULT,
  });
}

async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  if (!current.canAskAgain) {
    return false;
  }
  if (await AsyncStorage.getItem(PERMISSION_ASKED_KEY)) {
    return false;
  }

  const result = await enqueuePermissionRequest(async () => {
    if (await AsyncStorage.getItem(PERMISSION_ASKED_KEY)) {
      return Notifications.getPermissionsAsync();
    }
    const requested = await Notifications.requestPermissionsAsync();
    await AsyncStorage.setItem(PERMISSION_ASKED_KEY, "true");
    return requested;
  });
  return result.granted;
}

export async function getExpoPushToken(
  devicePushToken?: Notifications.DevicePushToken,
) {
  await ensureChannels();
  if (!(await ensurePermission())) {
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) {
    throw new Error("EAS project ID is missing");
  }

  const { data } = await Notifications.getExpoPushTokenAsync({
    projectId,
    devicePushToken,
  });
  return data;
}

export type PushData =
  | { type: "chat.message" | "chat.added"; chatId: number }
  | { type: "friend.request" }
  | { type: "friend.accepted"; username: string };

export function parsePushData(data: unknown): PushData | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const { type, chatId, username } = data as Record<string, unknown>;
  switch (type) {
    case "chat.message":
    case "chat.added": {
      const id = Number(chatId);
      return Number.isInteger(id) && id > 0 ? { type, chatId: id } : null;
    }
    case "friend.request":
      return { type };
    case "friend.accepted": {
      if (typeof username !== "string") {
        return null;
      }
      const normalized = normalizeUsername(username);
      return isValidUsername(normalized)
        ? { type, username: normalized }
        : null;
    }
    default:
      return null;
  }
}

function getPushChatId(data: unknown): number | null {
  const push = parsePushData(data);
  return push !== null && "chatId" in push ? push.chatId : null;
}

export function setUpNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const chatId = getPushChatId(notification.request.content.data);
      const isOpenChat = chatId !== null && chatId === getOpenChatId();
      return {
        shouldShowBanner: false,
        shouldShowList: !isOpenChat,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    },
  });
}

export async function dismissChatNotifications(chatId: number) {
  const presented = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    presented
      .filter(
        (notification) =>
          getPushChatId(notification.request.content.data) === chatId,
      )
      .map((notification) =>
        Notifications.dismissNotificationAsync(notification.request.identifier),
      ),
  );
}
