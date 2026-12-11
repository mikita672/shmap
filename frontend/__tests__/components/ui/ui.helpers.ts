/**
 * Helpers shared by the UI kit, profile, settings, feed and scan component tests.
 *
 * Icons from @expo/vector-icons render a <Text> holding the icon font glyph, so a test
 * can check which icon is shown by looking for that glyph. Some host elements have no
 * accessible role, label or testID (native switches, modals, spinners, backdrops); the
 * helpers below find them by host type, only where nothing semantic exists.
 */
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { fireEvent, screen } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

import type { MaterialIconName } from "@/lib/icons";

type IoniconName = keyof typeof Ionicons.glyphMap;

/** The text a MaterialIcons icon renders for `name`. */
export function materialGlyph(name: MaterialIconName): string {
  return String.fromCodePoint(Number(MaterialIcons.glyphMap[name]));
}

/** The text an Ionicons icon renders for `name`. */
export function ioniconGlyph(name: IoniconName): string {
  return String.fromCodePoint(Number(Ionicons.glyphMap[name]));
}

/** Every rendered host element of the given native type (e.g. "Modal", "AndroidSwitch"). */
export function queryAllHosts(type: string): TestInstance[] {
  return screen.container.queryAll((node) => node.type === type);
}

/** The single rendered host element of the given native type. */
export function getHost(type: string): TestInstance {
  const hosts = queryAllHosts(type);
  if (hosts.length !== 1) {
    throw new Error(
      `Expected one <${type}> host element, found ${hosts.length}`,
    );
  }
  return hosts[0];
}

/** Simulates the Android back button / iOS dismiss gesture on the open modal. */
export async function requestModalClose(): Promise<void> {
  await fireEvent(getHost("Modal"), "requestClose");
}

/**
 * Presses the dimmed backdrop of a <Popup>. It is hidden from accessibility on purpose
 * (importantForAccessibility="no"), so it is found by that prop.
 */
export async function pressPopupBackdrop(): Promise<void> {
  const [backdrop] = getHost("Modal").queryAll(
    (node) =>
      node.props.importantForAccessibility === "no" &&
      typeof node.props.onClick === "function",
  );
  await fireEvent.press(backdrop);
}
