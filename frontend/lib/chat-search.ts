import { hasSearchText, matchesFriendSearch } from "@/lib/friend-search";
import { foldForSearch } from "@/lib/search-text";
import type { ChatSummaryResponse } from "@/lib/types/api";

export function matchesChatSearch(
  chat: ChatSummaryResponse,
  query: string,
): boolean {
  if (!hasSearchText(query)) return true;

  if (chat.type === "DIRECT") {
    return matchesFriendSearch({ user: chat.otherUser }, query);
  }

  const text = foldForSearch(query.trim());
  return !text.startsWith("@") && foldForSearch(chat.name).includes(text);
}
