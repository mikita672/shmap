/**
 * Entry point for tests that render the real expo-router: layouts, navigation guards,
 * redirects and deep links. Import from here, not from "expo-router/testing-library":
 *
 *   import { renderRouter, screen } from "@/test/router";
 *
 *   const view = await renderRouter({ _layout: RootLayout, index: Index, ... }, { initialUrl: "/" });
 *   expect(view).toHavePathname("/login");
 *
 * Difference from expo-router's own helper: its testing library replaces
 * react-native-reanimated with react-native-reanimated/mock, which lacks APIs the app calls
 * at import time (configureReanimatedLogger and ReanimatedLogLevel in app/_layout.tsx). The
 * real Reanimated configured in test/setup.ts is kept instead.
 *
 * Like expo-router's helper, renderRouter switches the test to Jest fake timers.
 */
export { renderRouter, screen, testRouter } from "expo-router/testing-library";

jest.dontMock("react-native-reanimated");
