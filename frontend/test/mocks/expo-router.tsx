/**
 * Opt-in Jest mock for expo-router, for unit tests of screens, components and hooks that
 * navigate but are not themselves navigators:
 *
 *   jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
 *   import { router, useLocalSearchParams } from "expo-router";
 *   jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "5" });
 *   expect(router.push).toHaveBeenCalledWith({ pathname: "/chat/[chatId]", params: { chatId: "5" } });
 *
 * Layouts (Stack / Tabs / Stack.Protected) are better tested with the real router through
 * `renderRouter` from "expo-router/testing-library".
 *
 * Behaviour:
 * - `router` methods are jest.fn()s; `useRouter()` returns the same object.
 * - `useFocusEffect(cb)` runs `cb` like an effect (on mount and when `cb` changes) and runs
 *   its cleanup on unmount, i.e. the screen is treated as focused while mounted.
 * - `<Link>` renders a pressable that calls router.push / router.replace (with `replace`)
 *   on press; with `asChild` the press handler is passed to the child.
 * - `<Redirect>` renders a host view with testID "redirect" and the `href` prop.
 */
import React, { useEffect } from "react";
import { Pressable, View } from "react-native";

export const router = {
  push: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  dismiss: jest.fn(),
  dismissAll: jest.fn(),
  dismissTo: jest.fn(),
  setParams: jest.fn(),
  prefetch: jest.fn(),
  canGoBack: jest.fn(() => true),
  canDismiss: jest.fn(() => false),
};

export const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  emit: jest.fn(() => ({ defaultPrevented: false })),
  setOptions: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
  removeListener: jest.fn(),
  isFocused: jest.fn(() => true),
  canGoBack: jest.fn(() => true),
  getState: jest.fn(() => ({ index: 0, routes: [] })),
  getParent: jest.fn(),
  dispatch: jest.fn(),
};

export const useRouter = jest.fn(() => router);
export const useNavigation = jest.fn(() => navigation);
export const useLocalSearchParams = jest.fn(
  (): Record<string, string | string[]> => ({}),
);
export const useGlobalSearchParams = jest.fn(
  (): Record<string, string | string[]> => ({}),
);
export const useSegments = jest.fn((): string[] => []);
export const usePathname = jest.fn(() => "/");
export const useIsFocused = jest.fn(() => true);
export const useScrollToTop = jest.fn();

export function useFocusEffect(effect: () => void | (() => void)): void {
  useEffect(effect, [effect]);
}

type LinkProps = {
  href: unknown;
  replace?: boolean;
  push?: boolean;
  asChild?: boolean;
  children?: React.ReactNode;
  [key: string]: unknown;
};

export function Link({
  href,
  replace,
  push: _push,
  asChild,
  children,
  ...rest
}: LinkProps) {
  const onPress = () => (replace ? router.replace(href) : router.push(href));
  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(
      children as React.ReactElement<Record<string, unknown>>,
      {
        onPress,
      },
    );
  }
  return (
    <Pressable accessibilityRole="link" onPress={onPress} {...rest}>
      {children}
    </Pressable>
  );
}

export function Redirect(props: { href: unknown; [key: string]: unknown }) {
  return <View testID="redirect" {...props} />;
}

function Passthrough({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function Navigator({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}
Navigator.Screen = function Screen(_props: Record<string, unknown>) {
  return null;
};
Navigator.Protected = Passthrough;

export const Stack = Navigator;
export const Tabs = Navigator;
export const Slot = Passthrough;
export const ThemeProvider = Passthrough;
export const DefaultTheme = { dark: false, colors: {} };
export const DarkTheme = { dark: true, colors: {} };
