import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import {
  MESSAGES_CHANNEL_ID,
  dismissChatNotifications,
  getExpoPushToken,
  parsePushData,
  setUpNotificationHandler,
} from "@/lib/notifications";
import { setOpenChatId } from "@/lib/open-chat";
import {
  MOCK_EXPO_PUSH_TOKEN,
  PermissionStatus,
} from "@/test/mocks/expo-notifications";

// expo-constants' expoConfig is a read-only getter; this mock lets each test set the
// EAS project ID sources.
let mockExpoConfig: { extra?: { eas?: { projectId?: string } } } | null = null;
let mockEasConfig: { projectId?: string } | null = null;
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
    get easConfig() {
      return mockEasConfig;
    },
  },
}));

const ASKED_KEY = "notification-permission-asked";

function permissions(granted: boolean, canAskAgain = true) {
  return {
    status: granted ? PermissionStatus.GRANTED : PermissionStatus.UNDETERMINED,
    granted,
    canAskAgain,
    expires: "never" as const,
  };
}

function notification(identifier: string, data: unknown) {
  return {
    request: { identifier, content: { data } },
  } as unknown as Notifications.Notification;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockExpoConfig = { extra: { eas: { projectId: "project-from-app-config" } } };
  mockEasConfig = null;
  setOpenChatId(null);
});

describe("getExpoPushToken", () => {
  it("creates the Android messages channel with high importance", async () => {
    await getExpoPushToken();

    expect(MESSAGES_CHANNEL_ID).toBe("messages");
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      "messages",
      {
        name: "Messages",
        importance: AndroidImportance.HIGH,
      },
    );
  });

  it("creates no channel on iOS", async () => {
    jest.replaceProperty(Platform, "OS", "ios");

    await expect(getExpoPushToken()).resolves.toBe(MOCK_EXPO_PUSH_TOKEN);
    expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  });

  it("returns the Expo push token for the EAS project when permission is granted", async () => {
    const devicePushToken = { type: "android" as const, data: "fcm-token" };

    await expect(getExpoPushToken(devicePushToken)).resolves.toBe(
      MOCK_EXPO_PUSH_TOKEN,
    );

    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: "project-from-app-config",
      devicePushToken,
    });
  });

  it("falls back to the EAS config project ID", async () => {
    mockExpoConfig = { extra: {} };
    mockEasConfig = { projectId: "project-from-eas-config" };

    await getExpoPushToken();

    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: "project-from-eas-config",
      devicePushToken: undefined,
    });
  });

  it.each([
    { expoConfig: null, easConfig: null },
    { expoConfig: {}, easConfig: {} },
    { expoConfig: { extra: { eas: {} } }, easConfig: { projectId: "" } },
  ])(
    "throws when no EAS project ID is configured (%o)",
    async ({ expoConfig, easConfig }) => {
      mockExpoConfig = expoConfig;
      mockEasConfig = easConfig;

      await expect(getExpoPushToken()).rejects.toThrow(
        "EAS project ID is missing",
      );
      expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    },
  );

  it("returns null without asking when the user cannot be asked again", async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce(permissions(false, false));

    await expect(getExpoPushToken()).resolves.toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });

  it("returns null without asking again once the app has asked before", async () => {
    await AsyncStorage.setItem(ASKED_KEY, "true");
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce(permissions(false));

    await expect(getExpoPushToken()).resolves.toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("asks once, remembers it and returns the token when the user allows", async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce(permissions(false));
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce(permissions(true));

    await expect(getExpoPushToken()).resolves.toBe(MOCK_EXPO_PUSH_TOKEN);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    await expect(AsyncStorage.getItem(ASKED_KEY)).resolves.toBe("true");
  });

  it("asks once, remembers it and returns null when the user declines", async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce(permissions(false));
    jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({
      ...permissions(false),
      status: PermissionStatus.DENIED,
    });

    await expect(getExpoPushToken()).resolves.toBeNull();
    await expect(AsyncStorage.getItem(ASKED_KEY)).resolves.toBe("true");
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });

  it("shows the system prompt only once for concurrent calls", async () => {
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue(permissions(false));
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValue(permissions(false));

    const results = await Promise.all([getExpoPushToken(), getExpoPushToken()]);

    expect(results).toEqual([null, null]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("gives a concurrent call the permission the first call obtained", async () => {
    // Both calls see "not granted" before the prompt; the second one runs after the user
    // allowed in the first prompt and reads the new permission instead of asking again.
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValueOnce(permissions(false))
      .mockResolvedValueOnce(permissions(false))
      .mockResolvedValue(permissions(true));
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce(permissions(true));

    const results = await Promise.all([getExpoPushToken(), getExpoPushToken()]);

    expect(results).toEqual([MOCK_EXPO_PUSH_TOKEN, MOCK_EXPO_PUSH_TOKEN]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("rejects when the push token cannot be fetched", async () => {
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockRejectedValueOnce(new Error("FIS_AUTH_ERROR"));

    await expect(getExpoPushToken()).rejects.toThrow("FIS_AUTH_ERROR");
  });
});

describe("parsePushData", () => {
  it.each([
    [
      { type: "chat.message", chatId: 7 },
      { type: "chat.message", chatId: 7 },
    ],
    [
      { type: "chat.added", chatId: "12" },
      { type: "chat.added", chatId: 12 },
    ],
    [
      { type: "chat.message", chatId: 7, extra: "ignored" },
      { type: "chat.message", chatId: 7 },
    ],
    [{ type: "friend.request", requestId: 9 }, { type: "friend.request" }],
    [
      { type: "friend.accepted", userId: 3, username: "Ola.Nowak" },
      { type: "friend.accepted", username: "ola.nowak" },
    ],
  ])("reads %o", (data, expected) => {
    expect(parsePushData(data)).toEqual(expected);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "chat.message"],
    ["a number", 7],
    ["an unknown type", { type: "route.finished", chatId: 7 }],
    ["a missing type", { chatId: 7 }],
    ["a missing chat id", { type: "chat.message" }],
    ["a zero chat id", { type: "chat.message", chatId: 0 }],
    ["a negative chat id", { type: "chat.message", chatId: -3 }],
    ["a fractional chat id", { type: "chat.message", chatId: 1.5 }],
    ["a non-numeric chat id", { type: "chat.message", chatId: "abc" }],
    ["a missing username", { type: "friend.accepted", userId: 3 }],
    ["an invalid username", { type: "friend.accepted", username: "a/b" }],
  ])("returns null for %s", (_case, data) => {
    expect(parsePushData(data)).toBeNull();
  });
});

describe("setUpNotificationHandler", () => {
  async function handle(data: unknown) {
    setUpNotificationHandler();
    const [{ handleNotification }] = jest.mocked(
      Notifications.setNotificationHandler,
    ).mock.calls[0] as [Notifications.NotificationHandler];
    return handleNotification(notification("n1", data));
  }

  it("lists a chat push in the notification shade without a banner, sound or badge", async () => {
    setOpenChatId(3);

    await expect(handle({ type: "chat.message", chatId: 7 })).resolves.toEqual({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it("does not list a push for the chat that is open on screen", async () => {
    setOpenChatId(7);

    await expect(
      handle({ type: "chat.message", chatId: 7 }),
    ).resolves.toMatchObject({
      shouldShowList: false,
    });
  });

  it("lists pushes it cannot read", async () => {
    setOpenChatId(7);

    await expect(handle({ something: "else" })).resolves.toMatchObject({
      shouldShowList: true,
    });
  });
});

describe("dismissChatNotifications", () => {
  it("dismisses only the presented notifications of the chat", async () => {
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValueOnce([
        notification("a", { type: "chat.message", chatId: 7 }),
        notification("b", { type: "chat.message", chatId: 8 }),
        notification("c", { type: "chat.added", chatId: "7" }),
        notification("d", null),
      ]);

    await dismissChatNotifications(7);

    expect(
      jest.mocked(Notifications.dismissNotificationAsync).mock.calls,
    ).toEqual([["a"], ["c"]]);
  });

  it("dismisses nothing when no notification belongs to the chat", async () => {
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValueOnce([
        notification("b", { type: "chat.message", chatId: 8 }),
      ]);

    await dismissChatNotifications(7);

    expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalled();
  });

  it("rejects when a notification cannot be dismissed", async () => {
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValueOnce([
        notification("a", { type: "chat.message", chatId: 7 }),
      ]);
    jest
      .mocked(Notifications.dismissNotificationAsync)
      .mockRejectedValueOnce(new Error("not found"));

    await expect(dismissChatNotifications(7)).rejects.toThrow("not found");
  });
});
