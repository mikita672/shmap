/**
 * Helpers shared by the friends-area tests: queries for host elements that have no
 * accessible name (scroll views, avatars, spinners, modals), a deferred promise and a
 * QueryClient without retry delays.
 */
import { act, screen, waitFor } from "@testing-library/react-native";
import type { QueryClient } from "@tanstack/react-query";

import { createTestQueryClient } from "@/test/utils";

type HostElement = NonNullable<typeof screen.root>;

function hostElements(
  predicate: (node: HostElement) => boolean,
): HostElement[] {
  const root = screen.root;
  if (!root) return [];
  return [root, ...root.queryAll(predicate)].filter(predicate);
}

/** Host ScrollViews (FlatList / SectionList / ScrollView), in render order. */
export function scrollViews(): HostElement[] {
  return hostElements((node) => node.type === "RCTScrollView");
}

/** The only host ScrollView on the screen. */
export function getScrollView(): HostElement {
  const views = scrollViews();
  if (views.length !== 1) {
    throw new Error(`Expected one scroll view, found ${views.length}`);
  }
  return views[0];
}

/** URIs of the avatar photos (expo-image) on the screen, in render order. */
export function avatarPhotoUris(): string[] {
  return hostElements(
    (node) => node.type === "ViewManagerAdapter_ExpoImage",
  ).map((node) => (node.props.source as { uri: string }[])[0].uri);
}

/** Number of placeholder avatars (the account_circle SVG) on the screen. */
export function placeholderAvatarCount(): number {
  return hostElements((node) => node.type === "RNSVGSvgViewAndroid").length;
}

/** A promise with its resolve / reject exposed, to hold a request pending. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The host Modal of the only open popup. */
export function getModal(): HostElement {
  const modals = hostElements((node) => node.type === "Modal");
  if (modals.length !== 1) {
    throw new Error(`Expected one open modal, found ${modals.length}`);
  }
  return modals[0];
}

/** Whether a loading spinner (ActivityIndicator) is on the screen. */
export function isSpinnerShown(): boolean {
  return hostElements((node) => node.type === "ActivityIndicator").length > 0;
}

/**
 * A test QueryClient without retry delays: the profile list hooks retry other errors
 * twice with their own retry function, which would otherwise wait 1 s and 2 s.
 */
export function createNoDelayQueryClient() {
  const queryClient = createTestQueryClient();
  queryClient.setDefaultOptions({
    queries: { retry: false, retryDelay: 0, gcTime: Infinity, staleTime: 0 },
    mutations: { retry: false, gcTime: Infinity },
  });
  return queryClient;
}

/**
 * Ends a test cleanly: waits for running mutations, cancels queries still fetching and
 * lets React Query deliver its last observer notification (it batches them with a
 * zero-delay timeout) inside act, so no state update lands after the test.
 */
export async function settleQueryClient(queryClient: QueryClient) {
  await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  await act(async () => {
    await queryClient.cancelQueries();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });
}
