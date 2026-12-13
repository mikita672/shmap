import AsyncStorage from "@react-native-async-storage/async-storage";
import { toSearchPlace, type SearchPlace } from "@/lib/api/geocoding";

const HISTORY_KEY = "@search-history/places";
const MAX_HISTORY_ITEMS = 5;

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

export async function addToSearchHistory(place: SearchPlace): Promise<void> {
  const operation = updateQueue.then(async () => {
    const history = await getSearchHistory();
    const filtered = history.filter((item) => item.id !== place.id);
    const updated = [place, ...filtered].slice(0, MAX_HISTORY_ITEMS);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  });

  updateQueue = operation.catch(() => {});
  return operation;
}

export async function removeFromSearchHistory(id: string): Promise<void> {
  const history = await getSearchHistory();
  const updated = history.filter((item) => item.id !== id);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}

export async function clearSearchHistory(): Promise<void> {
  await AsyncStorage.removeItem(HISTORY_KEY);
}
