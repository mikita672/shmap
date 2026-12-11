/**
 * Helpers shared by the chats area tests (components/chats/* and the chat screens).
 */
import type { QueryClient } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

import { Ionicons, MaterialIcons } from "@/lib/icons";
import { createTestQueryClient } from "@/test/utils";

/**
 * A test QueryClient whose retries (where a hook sets its own `retry`, e.g. useChat or
 * useStaticMap) run without the default exponential back-off delay.
 */
export function createChatsQueryClient(): QueryClient {
  const client = createTestQueryClient();
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    ...defaults,
    queries: { ...defaults.queries, retryDelay: 0 },
  });
  return client;
}

/** The glyph a vector icon renders, so tests can check which icon is on screen. */
export function materialGlyph(
  name: keyof typeof MaterialIcons.glyphMap,
): string {
  return String.fromCodePoint(Number(MaterialIcons.glyphMap[name]));
}

export function ioniconGlyph(name: keyof typeof Ionicons.glyphMap): string {
  return String.fromCodePoint(Number(Ionicons.glyphMap[name]));
}

/** Host elements whose NativeWind className contains `fragment` (styling-only states). */
export function hostsWithClass(fragment: string): TestInstance[] {
  return screen.container.queryAll(
    (node) =>
      typeof node.type === "string" &&
      typeof node.props.className === "string" &&
      node.props.className.split(/\s+/).includes(fragment),
  );
}

/** URIs of the expo-image images on screen (avatars and static map previews). */
export function imageUris(): string[] {
  return screen.container
    .queryAll((node) => node.type === "ViewManagerAdapter_ExpoImage")
    .map((node) => {
      const source = node.props.source as { uri: string }[] | { uri: string };
      return Array.isArray(source) ? source[0].uri : source.uri;
    });
}

type MeasureCallback = (
  x: number,
  y: number,
  width: number,
  height: number,
  pageX: number,
  pageY: number,
) => void;

/**
 * React Native's Jest preset mocks host views with a shared `measure` jest.fn that never
 * calls back. @rn-primitives' dropdown menu only opens after it has measured its trigger,
 * so tests that open the attach menu give `measure` a layout.
 */
export function mockViewMeasure(): void {
  const nativeMethods = jest.requireActual<{
    default: { measure: jest.Mock };
  }>("@react-native/jest-preset/jest/MockNativeMethods").default;
  nativeMethods.measure.mockImplementation((callback: MeasureCallback) =>
    callback(0, 0, 48, 48, 12, 600),
  );
}

/** Host elements of a native type, e.g. "ActivityIndicator" or "RCTScrollView". */
export function hostsOfType(type: string): TestInstance[] {
  return screen.container.queryAll((node) => node.type === type);
}

/** Whether a loading spinner (ActivityIndicator) is on screen. */
export function isSpinnerShown(): boolean {
  return hostsOfType("ActivityIndicator").length > 0;
}

/**
 * Pulls to refresh the first scroll view on screen: calls its RefreshControl's onRefresh and
 * returns the refresh promise without waiting for it, so tests can check the spinner first.
 */
export async function pullToRefresh(): Promise<{
  finished: Promise<void> | void;
}> {
  const [scrollView] = hostsOfType("RCTScrollView");
  const refreshControl = scrollView.props.refreshControl as {
    props: { onRefresh: () => Promise<void> | void };
  };
  let refresh: Promise<void> | void = undefined;
  await act(() => {
    refresh = refreshControl.props.onRefresh();
  });
  // Wrapped so that awaiting this helper does not also wait for the refresh itself.
  return { finished: refresh };
}

/** The `refreshing` flag of the first scroll view's RefreshControl. */
export function isRefreshing(): boolean {
  const [scrollView] = hostsOfType("RCTScrollView");
  return Boolean(
    (scrollView.props.refreshControl as { props: { refreshing: boolean } })
      .props.refreshing,
  );
}

/**
 * Lets pending query responses and React Query's batched notifications (setTimeout 0) land
 * inside act(), so a test that has already asserted what it needs does not end with React
 * "not wrapped in act" warnings from answers that arrive later. Real timers only.
 */
export async function settleAsyncWork(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

/**
 * Drops every query and mutation of a test client together with their gc timers. Some chat
 * hooks set long gcTime values (static maps 30 min, message sends 24 h) that override the test
 * client's default, and a pending gc timer keeps Jest from exiting. Call after unmounting.
 */
export function disposeQueryClient(client: QueryClient): void {
  for (const mutation of client.getMutationCache().getAll()) {
    mutation.destroy();
  }
  client.clear();
}
