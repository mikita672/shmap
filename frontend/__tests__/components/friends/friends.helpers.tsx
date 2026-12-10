/**
 * Queries shared by the friends-area tests, for host elements that have no accessible
 * name: scroll views (pull to refresh) and avatars (photo vs placeholder icon).
 */
import { screen } from "@testing-library/react-native";

type HostElement = NonNullable<typeof screen.root>;

function hostElements(predicate: (node: HostElement) => boolean): HostElement[] {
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
  return hostElements((node) => node.type === "ViewManagerAdapter_ExpoImage").map(
    (node) => (node.props.source as { uri: string }[])[0].uri,
  );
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
