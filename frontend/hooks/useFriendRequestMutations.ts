import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner-native";
import { markFeedStale } from "@/hooks/useFeed";
import { friendActivityQueryOptions } from "@/hooks/useFriendActivity";
import { friendsQueryOptions } from "@/hooks/useFriends";
import { friendSuggestionsQueryOptions } from "@/hooks/useFriendSuggestions";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { AuthErrorCode } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

async function removeRequest(
  remove: (requestId: number) => Promise<unknown>,
  requestId: number,
) {
  try {
    await remove(requestId);
    return "REMOVED" as const;
  } catch (error) {
    if (isErrorCode(error, AuthErrorCode.FRIEND_REQUEST_NOT_FOUND)) {
      return "ALREADY_GONE" as const;
    }
    throw error;
  }
}

function invalidateFriendships(queryClient: QueryClient) {
  return [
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
  ];
}

export function useSendFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (receiverId: number) => {
      const { data } = await sendFriendRequest(receiverId);
      return data;
    },
    onSuccess: (result) => {
      if (result.outcome === "BECAME_FRIENDS") {
        toast.success("You're now friends");
      }
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't send the request"));
    },
    onSettled: (result) => {
      const invalidations = [
        queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
        queryClient.invalidateQueries({ queryKey: ["profiles"] }),
      ];
      if (result?.outcome !== "REQUEST_SENT") {
        invalidations.push(...invalidateFriendships(queryClient));
      }
      return Promise.all(invalidations);
    },
  });
}

export function useAcceptFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: acceptFriendRequest,
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't accept the request"));
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
        queryClient.invalidateQueries({
          queryKey: friendsQueryOptions.queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: friendActivityQueryOptions.queryKey,
        }),
        markFeedStale(queryClient),
        queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
        queryClient.invalidateQueries({ queryKey: ["profiles"] }),
      ]),
  });
}

export function useDeclineFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: number) =>
      removeRequest(declineFriendRequest, requestId),
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't decline the request"));
    },
    onSettled: (result) => {
      const invalidations = [
        queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["profiles"] }),
      ];
      if (result !== "REMOVED") {
        invalidations.push(
          queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
          ...invalidateFriendships(queryClient),
        );
      }
      return Promise.all(invalidations);
    },
  });
}

export function useCancelFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: number) =>
      removeRequest(cancelFriendRequest, requestId),
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't cancel the request"));
    },
    onSettled: (result) => {
      const invalidations = [
        queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
        queryClient.invalidateQueries({ queryKey: ["profiles"] }),
      ];
      if (result !== "REMOVED") {
        invalidations.push(...invalidateFriendships(queryClient));
      }
      return Promise.all(invalidations);
    },
  });
}
