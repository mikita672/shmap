/**
 * The shared expo-router mock (test/mocks/expo-router.tsx) with a useFocusEffect that can
 * be focused again. Like the shared mock, a screen counts as focused while mounted; in
 * addition `refocus()` simulates leaving the screen and coming back (the effect's cleanup,
 * then the effect again) without changing the callback, as React Navigation does.
 *
 *   jest.mock("expo-router", () => require("./focus.helpers").expoRouterWithRefocus);
 *   await refocus();
 */
import { useEffect, useState } from "react";
import { act } from "@testing-library/react-native";

import * as sharedRouterMock from "@/test/mocks/expo-router";

const focusListeners = new Set<() => void>();

function useFocusEffect(effect: () => void | (() => void)): void {
  const [focusCount, setFocusCount] = useState(0);

  useEffect(() => {
    const onFocus = () => setFocusCount((count) => count + 1);
    focusListeners.add(onFocus);
    return () => {
      focusListeners.delete(onFocus);
    };
  }, []);

  // Re-run on every refocus as well as when the callback changes.
  useEffect(effect, [effect, focusCount]);
}

export const expoRouterWithRefocus = { ...sharedRouterMock, useFocusEffect };

/** Blurs and focuses every mounted screen again. */
export async function refocus(): Promise<void> {
  await act(() => {
    focusListeners.forEach((onFocus) => onFocus());
  });
}
