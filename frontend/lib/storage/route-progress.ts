import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY_PREFIX = "@shmap:route-progress/";

export async function getRouteProgress(
  routeId: number,
): Promise<number[] | null> {
  try {
    const raw = await AsyncStorage.getItem(getKey(routeId));
    const value: unknown = raw === null ? null : JSON.parse(raw);
    return isStopIds(value) ? value : null;
  } catch {
    return null;
  }
}

export async function saveRouteProgress(
  routeId: number,
  passedStopIds: number[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(getKey(routeId), JSON.stringify(passedStopIds));
  } catch {}
}

export async function removeRouteProgress(routeId: number): Promise<void> {
  try {
    await AsyncStorage.removeItem(getKey(routeId));
  } catch {}
}

export async function clearRouteProgress(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(
      keys.filter((key) => key.startsWith(KEY_PREFIX)),
    );
  } catch {}
}

function getKey(routeId: number) {
  return `${KEY_PREFIX}${routeId}`;
}

function isStopIds(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(Number.isInteger);
}
