import type { QueryClient } from "@tanstack/react-query";
import { markFeedStale } from "@/hooks/useFeed";
import { friendActivityQueryOptions } from "@/hooks/useFriendActivity";
import { friendsQueryOptions } from "@/hooks/useFriends";
import { friendSuggestionsQueryOptions } from "@/hooks/useFriendSuggestions";

export function refreshFriendRequests(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
    queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
    queryClient.invalidateQueries({ queryKey: ["profiles"] }),
  ]);
}

export function refreshFriendships(queryClient: QueryClient) {
  return Promise.all([
    refreshFriendRequests(queryClient),
    queryClient.invalidateQueries({
      queryKey: friendSuggestionsQueryOptions.queryKey,
    }),
    queryClient.invalidateQueries({
      queryKey: friendsQueryOptions.queryKey,
    }),
    queryClient.invalidateQueries({
      queryKey: friendActivityQueryOptions.queryKey,
    }),
    markFeedStale(queryClient),
  ]);
}
