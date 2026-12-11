/**
 * Jest mock for expo-notifications. The real module needs native modules that jest-expo
 * does not mock (e.g. ExpoNotificationChannelManager), so the functions the app calls are
 * jest.fn()s. `resetExpoNotificationsMock()` restores the defaults below (granted
 * permission, a fixed Expo push token, no presented notifications); test/setup.ts calls it
 * before every test. Constants are copied from expo-notifications 57.
 */
export const DEFAULT_ACTION_IDENTIFIER =
  "expo.modules.notifications.actions.DEFAULT";

export enum AndroidImportance {
  UNKNOWN = 0,
  UNSPECIFIED = 1,
  NONE = 2,
  MIN = 3,
  LOW = 4,
  DEFAULT = 5,
  HIGH = 6,
  MAX = 7,
}

export enum PermissionStatus {
  GRANTED = "granted",
  UNDETERMINED = "undetermined",
  DENIED = "denied",
}

export const MOCK_EXPO_PUSH_TOKEN = "ExponentPushToken[test-token]";

export const setNotificationHandler = jest.fn();
export const setNotificationChannelAsync = jest.fn();
export const getPermissionsAsync = jest.fn();
export const requestPermissionsAsync = jest.fn();
export const getExpoPushTokenAsync = jest.fn();
export const getDevicePushTokenAsync = jest.fn();
export const addPushTokenListener = jest.fn();
export const addNotificationReceivedListener = jest.fn();
export const addNotificationResponseReceivedListener = jest.fn();
export const useLastNotificationResponse = jest.fn();
export const getLastNotificationResponse = jest.fn();
export const getLastNotificationResponseAsync = jest.fn();
export const clearLastNotificationResponse = jest.fn();
export const clearLastNotificationResponseAsync = jest.fn();
export const getPresentedNotificationsAsync = jest.fn();
export const dismissNotificationAsync = jest.fn();
export const dismissAllNotificationsAsync = jest.fn();
export const setBadgeCountAsync = jest.fn();

export function grantedPermissions() {
  return {
    status: PermissionStatus.GRANTED,
    granted: true,
    canAskAgain: true,
    expires: "never",
  };
}

export function resetExpoNotificationsMock(): void {
  setNotificationChannelAsync.mockResolvedValue(null);
  getPermissionsAsync.mockResolvedValue(grantedPermissions());
  requestPermissionsAsync.mockResolvedValue(grantedPermissions());
  getExpoPushTokenAsync.mockResolvedValue({
    type: "expo",
    data: MOCK_EXPO_PUSH_TOKEN,
  });
  getDevicePushTokenAsync.mockResolvedValue({
    type: "android",
    data: "device-token",
  });
  addPushTokenListener.mockReturnValue({ remove: jest.fn() });
  addNotificationReceivedListener.mockReturnValue({ remove: jest.fn() });
  addNotificationResponseReceivedListener.mockReturnValue({
    remove: jest.fn(),
  });
  useLastNotificationResponse.mockReturnValue(undefined);
  getLastNotificationResponse.mockReturnValue(null);
  getLastNotificationResponseAsync.mockResolvedValue(null);
  clearLastNotificationResponseAsync.mockResolvedValue(undefined);
  getPresentedNotificationsAsync.mockResolvedValue([]);
  dismissNotificationAsync.mockResolvedValue(undefined);
  dismissAllNotificationsAsync.mockResolvedValue(undefined);
  setBadgeCountAsync.mockResolvedValue(true);
}
