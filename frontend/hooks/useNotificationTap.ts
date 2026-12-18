import { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { router, useSegments } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { refreshFriendRequests, refreshFriendships } from "@/lib/friend-cache";
import { getOpenChatId } from "@/lib/open-chat";
import { parsePushData } from "@/lib/notifications";
import { getProfileHref } from "@/lib/profile-link";

function dismissOpenScreens() {
  if (router.canDismiss()) {
    router.dismissAll();
  }
}

export function useNotificationTap() {
  const { isAuthenticated, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const hasLeftIndex = useSegments().length > 0;
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!response || isLoading) {
      return;
    }
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
      return;
    }
    if (isAuthenticated && !hasLeftIndex) {
      return;
    }

    Notifications.clearLastNotificationResponse();

    if (!isAuthenticated) {
      return;
    }

    const push = parsePushData(response.notification.request.content.data);
    switch (push?.type) {
      case "chat.message":
      case "chat.added":
        if (push.chatId === getOpenChatId()) {
          return;
        }
        dismissOpenScreens();
        router.navigate("/chats");
        router.push({
          pathname: "/chat/[chatId]",
          params: { chatId: String(push.chatId) },
        });
        return;
      case "friend.request":
        void refreshFriendRequests(queryClient);
        dismissOpenScreens();
        router.navigate(
          { pathname: "/friends/hub", params: { tab: "requests" } },
          { withAnchor: true },
        );
        return;
      case "friend.accepted":
        void refreshFriendships(queryClient);
        dismissOpenScreens();
        router.navigate(getProfileHref(push.username), { withAnchor: true });
        return;
    }
  }, [response, isLoading, isAuthenticated, hasLeftIndex, queryClient]);
}
