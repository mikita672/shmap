import AsyncStorage from "@react-native-async-storage/async-storage";
import { toSearchPlace, type SearchPlace } from "@/lib/api/geocoding";

const HISTORY_KEY = "@search-history/places";
export const MAX_HISTORY_ITEMS = 5;

export async function getSearchHistory(): Promise<SearchPlace[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];

  try {
    const history = JSON.parse(raw) as SearchPlace[];
    return history.map((item) =>
      item.details ? toSearchPlace(item.details) : item,
    );
  } catch {
    return [];
  }
}

let updateQueue = Promise.resolve();

function enqueueUpdate(update: () => Promise<void>): Promise<void> {
  const operation = updateQueue.then(update);
  updateQueue = operation.catch(() => {});
  return operation;
}

export function addToSearchHistory(place: SearchPlace): Promise<void> {
  return enqueueUpdate(async () => {
    const history = await getSearchHistory();
    const filtered = history.filter((item) => item.id !== place.id);
    const updated = [place, ...filtered].slice(0, MAX_HISTORY_ITEMS);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  });
}

export function removeFromSearchHistory(id: string): Promise<void> {
  return enqueueUpdate(async () => {
    const history = await getSearchHistory();
    const updated = history.filter((item) => item.id !== id);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  });
}

export function clearSearchHistory(): Promise<void> {
  return enqueueUpdate(() => AsyncStorage.removeItem(HISTORY_KEY));
}
