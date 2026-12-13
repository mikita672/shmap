/**
 * Entry point for tests that render the real expo-router: layouts, navigation guards,
 * redirects and deep links. Import from here, not from "expo-router/testing-library":
 *
 *   import { renderRouter, screen } from "@/test/router";
 *
 *   const view = await renderRouter({ _layout: RootLayout, index: Index, ... }, { initialUrl: "/" });
 *   expect(view).toHavePathname("/login");
 *
 * Differences from expo-router's own helper, both needed with React Native Testing
 * Library v14:
 * - expo-router's testing library replaces react-native-reanimated with
 *   react-native-reanimated/mock, which lacks APIs the app calls at import time
 *   (configureReanimatedLogger and ReanimatedLogLevel in app/_layout.tsx). The real
 *   Reanimated configured in test/setup.ts is kept instead.
 * - RNTL v14's render is async. expo-router attaches getPathname()/getSegments()/... to the
 *   pending promise, so they are lost on `await`; this wrapper awaits the render and puts
 *   them back on the result, which the toHavePathname/toHaveSegments/... matchers read.
 *
 * Like expo-router's helper, renderRouter switches the test to Jest fake timers.
 */
import {
  renderRouter as expoRenderRouter,
  screen,
  testRouter,
} from "expo-router/testing-library";

jest.dontMock("react-native-reanimated");

type RouteInfoHelpers = Pick<
  ReturnType<typeof expoRenderRouter>,
  | "getPathname"
  | "getSegments"
  | "getSearchParams"
  | "getPathnameWithParams"
  | "getRouterState"
>;

export async function renderRouter(
  ...args: Parameters<typeof expoRenderRouter>
) {
  const pending = expoRenderRouter(...args);
  const helpers: RouteInfoHelpers = {
    getPathname: pending.getPathname,
    getSegments: pending.getSegments,
    getSearchParams: pending.getSearchParams,
    getPathnameWithParams: pending.getPathnameWithParams,
    getRouterState: pending.getRouterState,
  };
  const result = await pending;
  return Object.assign(result, helpers);
}

export { screen, testRouter };
