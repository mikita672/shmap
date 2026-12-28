/**
 * Render helpers that supply the app-level contexts a component or hook reads:
 * React Query, theme (ThemeContext) and auth (AuthContext). The real providers can be
 * rendered instead when they are the subject of a test.
 *
 *   const { queryClient } = await renderWithProviders(<FriendsList />, { isDark: true });
 *   const { result } = await renderHookWithProviders(() => useFriends(), { queryClient });
 */
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  render,
  renderHook,
  type RenderHookOptions,
  type RenderOptions,
} from "@testing-library/react-native";
import type { ViewStyle } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { getAnimatedStyle as getReanimatedStyle } from "react-native-reanimated";

import { AuthContext } from "@/providers/AuthProvider";
import {
  ThemeContext,
  type ThemeContextValue,
} from "@/providers/ThemeProvider";

export type AuthContextValue = NonNullable<
  React.ContextType<typeof AuthContext>
>;

/** A QueryClient that never retries and never garbage-collects during a test. */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

export function createThemeValue(
  overrides: Partial<ThemeContextValue> = {},
): ThemeContextValue {
  const isDark = overrides.isDark ?? overrides.colorScheme === "dark";
  return {
    themePreference: "auto",
    colorScheme: isDark ? "dark" : "light",
    isDark,
    isLoading: false,
    setThemePreference: jest.fn(async () => {}),
    ...overrides,
  };
}

export function createAuthValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    isLoading: false,
    isAuthenticated: true,
    pendingRedirect: null,
    signIn: jest.fn(async () => {}),
    signUp: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    clearPendingRedirect: jest.fn(),
    pendingLink: null,
    setPendingLink: jest.fn(),
    clearPendingLink: jest.fn(),
    ...overrides,
  };
}

export interface ProviderOptions {
  queryClient?: QueryClient;
  /** Shortcut for `theme: { isDark }`. */
  isDark?: boolean;
  theme?: Partial<ThemeContextValue>;
  auth?: Partial<AuthContextValue>;
  /**
   * Renders inside GestureHandlerRootView, as app/_layout.tsx does. Gesture Handler 3 throws
   * for a GestureDetector outside of it. The root view then becomes `screen.root`.
   */
  gestureRoot?: boolean;
}

function buildWrapper({
  queryClient,
  isDark,
  theme,
  auth,
  gestureRoot,
}: ProviderOptions) {
  const client = queryClient ?? createTestQueryClient();
  const themeValue = createThemeValue({
    ...(isDark === undefined ? {} : { isDark }),
    ...theme,
  });
  const authValue = createAuthValue(auth);

  function Providers({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ThemeContext.Provider value={themeValue}>
          <AuthContext.Provider value={authValue}>
            {gestureRoot ? (
              <GestureHandlerRootView>{children}</GestureHandlerRootView>
            ) : (
              children
            )}
          </AuthContext.Provider>
        </ThemeContext.Provider>
      </QueryClientProvider>
    );
  }

  return { Providers, queryClient: client, theme: themeValue, auth: authValue };
}

export async function renderWithProviders(
  ui: React.ReactElement,
  options: ProviderOptions & Omit<RenderOptions, "wrapper"> = {},
) {
  const { queryClient, isDark, theme, auth, gestureRoot, ...renderOptions } =
    options;
  const wrapper = buildWrapper({
    queryClient,
    isDark,
    theme,
    auth,
    gestureRoot,
  });
  const result = await render(ui, {
    ...renderOptions,
    wrapper: wrapper.Providers,
  });
  return {
    ...result,
    queryClient: wrapper.queryClient,
    theme: wrapper.theme,
    auth: wrapper.auth,
  };
}

export async function renderHookWithProviders<Result, Props>(
  hook: (props: Props) => Result,
  options: ProviderOptions & Omit<RenderHookOptions<Props>, "wrapper"> = {},
) {
  const { queryClient, isDark, theme, auth, gestureRoot, ...hookOptions } =
    options;
  const wrapper = buildWrapper({
    queryClient,
    isDark,
    theme,
    auth,
    gestureRoot,
  });
  const result = await renderHook(hook, {
    ...(hookOptions as RenderHookOptions<Props>),
    wrapper: wrapper.Providers,
  });
  return {
    ...result,
    queryClient: wrapper.queryClient,
    theme: wrapper.theme,
    auth: wrapper.auth,
  };
}

/**
 * Reanimated's getAnimatedStyle with a usable type: 4.7 publishes the web signature, which
 * takes nothing and returns void (software-mansion/react-native-reanimated#11082).
 */
export const getAnimatedStyle = getReanimatedStyle as unknown as (component: {
  props: Record<string, unknown>;
}) => ViewStyle;

/** Resolves after pending promise callbacks (microtasks) have run. */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) =>
    jest.requireActual("timers").setImmediate(resolve),
  );
}
