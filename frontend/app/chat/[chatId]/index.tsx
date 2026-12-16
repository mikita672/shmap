import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ChatHeader } from "@/components/chats/chat-header";
import { Composer } from "@/components/chats/composer";
import { MessageList } from "@/components/chats/message-list";
import { ReadOnlyBar } from "@/components/chats/read-only-bar";
import { RouteBar } from "@/components/chats/route-bar";
import { FriendActionsMenu } from "@/components/friends/friend-actions-menu";
import { AddToRoutePopup } from "@/components/routes/add-to-route-popup";
import { NewRoutePopup } from "@/components/routes/new-route-popup";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { Text } from "@/components/ui/text";
import { useChat } from "@/hooks/useChat";
import { useChatRoutes } from "@/hooks/useChatRoutes";
import { useFriendActionsMenu } from "@/hooks/useFriendActionsMenu";
import { useFriends } from "@/hooks/useFriends";
import { useMarkReadWhileOpen } from "@/hooks/useMarkChatRead";
import { useOpenProfile } from "@/hooks/useOpenProfile";
import { useReadPositionOnOpen } from "@/hooks/useReadPositionOnOpen";
import { useSendMessage } from "@/hooks/useSendMessage";
import { dismissChatNotifications } from "@/lib/notifications";
import { setOpenChatId } from "@/lib/open-chat";
import { AuthErrorCode, type ChatPlace } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export default function ChatScreen() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: chat, isPending, error, refetch } = useChat(Number(chatId));
  const readUpTo = useReadPositionOnOpen(Number(chatId));
  useMarkReadWhileOpen(Number(chatId), readUpTo);
  useFocusEffect(
    useCallback(() => {
      setOpenChatId(Number(chatId));
      dismissChatNotifications(Number(chatId)).catch(console.warn);
      return () => setOpenChatId(null);
    }, [chatId]),
  );
  const { data: friends } = useFriends();
  const { data: routes } = useChatRoutes(Number(chatId));
  const plannedRoutes = routes?.filter((route) => route.finishedOn === null);
  const latestRoute = plannedRoutes?.[0];
  const moreRouteCount = plannedRoutes ? plannedRoutes.length - 1 : 0;
  const { send } = useSendMessage(Number(chatId));
  const menu = useFriendActionsMenu();
  const openProfile = useOpenProfile();
  const [isNewRouteOpen, setIsNewRouteOpen] = useState(false);
  const [placeToAdd, setPlaceToAdd] = useState<ChatPlace | null>(null);
  const [isAddToRouteOpen, setIsAddToRouteOpen] = useState(false);

  const handleMore = () => {
    if (chat?.type !== "DIRECT") {
      return;
    }
    const otherUser = chat.members[0];
    if (!otherUser) {
      return;
    }
    const friend = friends?.find((f) => f.user.id === otherUser.id);
    menu.open({
      user: otherUser,
      isFriend: chat.canSend,
      favorite: friend?.favorite ?? false,
      muted: friend?.muted ?? false,
    });
  };

  const handleOpenInfo = () => {
    router.push({
      pathname: "/chat/[chatId]/info",
      params: { chatId: String(chatId) },
    });
  };

  const handleOpenProfile = () => {
    const otherUser = chat?.members[0];
    if (otherUser) {
      openProfile(otherUser);
    }
  };

  return (
    <View
      testID="screen-chat"
      className="flex-1 bg-background"
      style={{ paddingBottom: insets.bottom }}
    >
      <ChatHeader
        testID="chat-header"
        chat={chat}
        onMore={
          chat?.type === "DIRECT"
            ? handleMore
            : chat?.type === "GROUP"
              ? handleOpenInfo
              : undefined
        }
        onPress={
          chat?.type === "GROUP"
            ? handleOpenInfo
            : chat?.type === "DIRECT"
              ? handleOpenProfile
              : undefined
        }
      />

      {isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : !chat ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          {isErrorCode(error, AuthErrorCode.CHAT_NOT_FOUND) ? (
            <NoteCard
              className="self-stretch"
              title="This chat isn't available"
              description="You may have left it, or it no longer exists"
            />
          ) : (
            <>
              <Text className="text-center">
                {getErrorMessage(error, "Couldn't load this chat")}
              </Text>
              <Button testID="chat-retry" onPress={() => refetch()}>
                <Text>Retry</Text>
              </Button>
            </>
          )}
        </View>
      ) : (
        <>
          {latestRoute && (
            <RouteBar
              testID="route-bar"
              className="mt-2.5"
              route={latestRoute}
              moreCount={moreRouteCount}
              onPress={() =>
                router.push({
                  pathname: "/route/[routeId]",
                  params: { routeId: String(latestRoute.id) },
                })
              }
              onOpenList={() =>
                router.push({
                  pathname: "/chat/[chatId]/routes",
                  params: { chatId: String(chat.id) },
                })
              }
            />
          )}
          <MessageList
            chatId={chat.id}
            isGroup={chat.type === "GROUP"}
            readUpTo={readUpTo}
            onPlaceLongPress={
              chat.canSend
                ? (place) => {
                    setPlaceToAdd(place);
                    setIsAddToRouteOpen(true);
                  }
                : undefined
            }
          />
          {chat.canSend ? (
            <KeyboardStickyView offset={{ opened: insets.bottom }}>
              <Composer
                onSend={(text) => send({ text })}
                onSendPlace={() =>
                  router.push({
                    pathname: "/chat/[chatId]/pick-place",
                    params: { chatId: String(chat.id) },
                  })
                }
                onStartRoute={() => setIsNewRouteOpen(true)}
              />
            </KeyboardStickyView>
          ) : (
            <ReadOnlyBar
              firstName={chat.members[0]?.firstName ?? ""}
              username={chat.members[0]?.username}
            />
          )}
        </>
      )}

      {chat && (
        <NewRoutePopup
          chat={chat}
          visible={isNewRouteOpen}
          onClose={() => setIsNewRouteOpen(false)}
          onCreated={(route) => {
            setIsNewRouteOpen(false);
            router.push({
              pathname: "/route/[routeId]",
              params: { routeId: String(route.id) },
            });
          }}
        />
      )}

      {chat && (
        <AddToRoutePopup
          chat={chat}
          place={placeToAdd}
          visible={isAddToRouteOpen}
          onClose={() => setIsAddToRouteOpen(false)}
        />
      )}

      {menu.person && (
        <FriendActionsMenu
          key={menu.key}
          person={menu.person}
          visible={menu.visible}
          onClose={menu.close}
          onBlocked={() => router.back()}
        />
      )}
    </View>
  );
}
