import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useNavigation } from "expo-router";
import { toast } from "sonner-native";
import {
  addChatMembers,
  createGroupChat,
  leaveChat,
  openDirectChat,
} from "@/lib/api/chats";
import { refetchUnreadTotal } from "@/lib/chat-cache";
import {
  AuthErrorCode,
  type ChatResponse,
  type CreateGroupChatRequest,
} from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";
import { chatQueryOptions } from "@/hooks/useChat";
import { chatsQueryOptions } from "@/hooks/useChats";
import { friendsQueryOptions } from "@/hooks/useFriends";

export function useOpenDirectChat() {
  const queryClient = useQueryClient();
  const navigation = useNavigation();

  return useMutation({
    mutationFn: async (userId: number) => {
      const response = await openDirectChat(userId);
      return response.data;
    },
    onSuccess: (chat) => {
      queryClient.setQueryData(chatQueryOptions(chat.id).queryKey, chat);
      const state = navigation.getState();
      const previous = state?.routes[state.index - 1];
      const params = previous?.params as { chatId?: string } | undefined;
      if (
        previous?.name === "chat/[chatId]/index" &&
        params?.chatId === String(chat.id)
      ) {
        router.back();
        return;
      }
      router.push({
        pathname: "/chat/[chatId]",
        params: { chatId: String(chat.id) },
      });
    },
    onError: (error) => {
      const isGone =
        isErrorCode(error, AuthErrorCode.NOT_FRIENDS) ||
        isErrorCode(error, AuthErrorCode.USER_NOT_FOUND);
      if (isGone) {
        void queryClient.invalidateQueries({
          queryKey: friendsQueryOptions.queryKey,
        });
        void queryClient.invalidateQueries({ queryKey: ["profiles"] });
      }
      toast.error(getErrorMessage(error, "Couldn't open chat"));
    },
  });
}

export const createGroupMutationKey = ["create-group"];

export function useCreateGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: createGroupMutationKey,
    mutationFn: async (data: CreateGroupChatRequest) => {
      const response = await createGroupChat(data);
      return response.data;
    },
    onSuccess: async (chat) => {
      queryClient.setQueryData(["chats", chat.id], chat);
      await queryClient.refetchQueries({ queryKey: ["chats"], exact: true });
      router.dismissAll();
      router.push({
        pathname: "/chat/[chatId]",
        params: { chatId: String(chat.id) },
      });
    },
    onError: (error) => {
      const isNotFriends = isErrorCode(error, AuthErrorCode.NOT_FRIENDS);
      toast.error(
        isNotFriends
          ? getErrorMessage(error, "You can only add friends to a group")
          : getErrorMessage(error, "Couldn't create group"),
      );
      if (isNotFriends) {
        return queryClient.invalidateQueries({
          queryKey: friendsQueryOptions.queryKey,
        });
      }
    },
  });
}

export function useLeaveChat() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (chatId: number) => {
      await leaveChat(chatId);
      return chatId;
    },
    onSuccess: async (chatId) => {
      queryClient.removeQueries({ queryKey: ["chats", chatId] });
      void refetchUnreadTotal(queryClient);
      await queryClient.refetchQueries({ queryKey: ["chats"], exact: true });
      router.dismissAll();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't leave group"));
    },
  });
}

interface AddChatMembersVariables {
  chatId: number;
  userIds: number[];
}

interface UseAddChatMembersOptions {
  onAdded?: (chat: ChatResponse) => void;
}

export function useAddChatMembers({ onAdded }: UseAddChatMembersOptions = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ chatId, userIds }: AddChatMembersVariables) => {
      const response = await addChatMembers(chatId, userIds);
      return response.data;
    },
    onSuccess: async (chat) => {
      queryClient.setQueryData(["chats", chat.id], chat);
      await queryClient.refetchQueries({ queryKey: ["chats"], exact: true });
      onAdded?.(chat);
      router.back();
    },
    onError: (error, { chatId }) => {
      if (isErrorCode(error, AuthErrorCode.CHAT_NOT_FOUND)) {
        void queryClient.invalidateQueries({
          queryKey: chatsQueryOptions.queryKey,
          exact: true,
        });
      }
      const isNotFriends = isErrorCode(error, AuthErrorCode.NOT_FRIENDS);
      toast.error(
        isNotFriends
          ? getErrorMessage(error, "You can only add friends to a group")
          : getErrorMessage(error, "Couldn't add members"),
      );
      if (isNotFriends) {
        return Promise.all([
          queryClient.invalidateQueries({
            queryKey: friendsQueryOptions.queryKey,
          }),
          queryClient.invalidateQueries({
            queryKey: chatQueryOptions(chatId).queryKey,
            exact: true,
          }),
        ]);
      }
    },
  });
}
