import { foldForSearch } from "@/lib/search-text";
import type { FriendResponse } from "@/lib/types/api";

export function matchesFriendSearch(
  { user }: Pick<FriendResponse, "user">,
  query: string,
): boolean {
  const text = foldForSearch(query.trim());
  const username = foldForSearch(user.username);

  if (text.startsWith("@")) {
    return username.startsWith(text.slice(1).trim());
  }

  const fullName = foldForSearch(`${user.firstName} ${user.lastName}`);
  return fullName.includes(text) || username.includes(text);
}

export function hasSearchText(query: string): boolean {
  const text = query.trim();
  const searchText = text.startsWith("@") ? text.slice(1).trim() : text;
  return searchText !== "";
}
