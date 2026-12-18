import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner-native";
import { markFeedStale } from "@/hooks/useFeed";
import { friendActivityQueryOptions } from "@/hooks/useFriendActivity";
import { friendsQueryOptions } from "@/hooks/useFriends";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { refreshFriendRequests, refreshFriendships } from "@/lib/friend-cache";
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
    onSettled: (result) =>
      result?.outcome === "REQUEST_SENT"
        ? refreshFriendRequests(queryClient)
        : refreshFriendships(queryClient),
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
    onSettled: (result) =>
      result === "REMOVED"
        ? Promise.all([
            queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
            queryClient.invalidateQueries({ queryKey: ["profiles"] }),
          ])
        : refreshFriendships(queryClient),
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
    onSettled: (result) =>
      result === "REMOVED"
        ? refreshFriendRequests(queryClient)
        : refreshFriendships(queryClient),
  });
}
