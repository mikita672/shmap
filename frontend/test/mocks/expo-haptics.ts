/**
 * Jest mock for expo-haptics: the enums are the real ones, the feedback functions are
 * jest.fn()s that resolve, so components can fire haptics and tests can assert them.
 */
const actual =
  jest.requireActual<typeof import("expo-haptics")>("expo-haptics");

export const ImpactFeedbackStyle = actual.ImpactFeedbackStyle;
export const NotificationFeedbackType = actual.NotificationFeedbackType;
export const AndroidHaptics = actual.AndroidHaptics;

export const impactAsync = jest.fn(async () => {});
export const notificationAsync = jest.fn(async () => {});
export const selectionAsync = jest.fn(async () => {});
export const performAndroidHapticsAsync = jest.fn(async () => {});
