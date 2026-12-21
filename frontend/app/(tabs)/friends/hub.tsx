import { useCallback, useState } from "react";
import { BackHandler, View } from "react-native";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useMutationState } from "@tanstack/react-query";
import { toast } from "sonner-native";
import { FriendsList } from "@/components/friends/friends-list";
import { RequestsList } from "@/components/friends/requests-list";
import { Button } from "@/components/ui/button";
import { RoundButton } from "@/components/ui/round-button";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SelectionHeader } from "@/components/ui/selection-header";
import {
  SegmentedControl,
  type Segment,
} from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { createGroupMutationKey } from "@/hooks/useChatMutations";
import { useFriends } from "@/hooks/useFriends";
import { useIncomingRequestCount } from "@/hooks/useIncomingRequestCount";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";
import { pickedFriends } from "@/lib/picked-friends";

type HubTab = "friends" | "requests";

const MAX_GROUP_PICKS = 50;

export default function FriendsHubScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: HubTab = params.tab === "requests" ? "requests" : "friends";
  const [selectedIds, setSelectedIds] = useState<Set<number> | null>(null);
  const [selectStartedAt, setSelectStartedAt] = useState<number | null>(null);
  const createdAt = useMutationState({
    filters: { mutationKey: createGroupMutationKey, status: "success" },
    select: (mutation) => mutation.state.submittedAt,
  });
  const lastCreatedAt = createdAt.at(-1);

  const isGroupCreated =
    selectStartedAt !== null &&
    lastCreatedAt !== undefined &&
    lastCreatedAt > selectStartedAt;

  if (selectedIds !== null && (tab !== "friends" || isGroupCreated)) {
    setSelectedIds(null);
    setSelectStartedAt(null);
  }

  const startSelecting = (firstId?: number) => {
    setSelectedIds(new Set(firstId === undefined ? [] : [firstId]));
    setSelectStartedAt(Date.now());
  };

  const stopSelecting = () => {
    setSelectedIds(null);
    setSelectStartedAt(null);
  };

  const isSelecting = selectedIds !== null;

  useFocusEffect(
    useCallback(() => {
      if (!isSelecting) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          stopSelecting();
          return true;
        },
      );
      return () => subscription.remove();
    }, [isSelecting]),
  );

  const { data: friends } = useFriends();
  const picked = pickedFriends(friends, selectedIds ?? []);

  const handleToggle = (friendId: number) => {
    const next = new Set(picked.map((friend) => friend.user.id));
    if (next.has(friendId)) {
      next.delete(friendId);
    } else if (next.size >= MAX_GROUP_PICKS) {
      toast(`A group can start with up to ${MAX_GROUP_PICKS} friends`);
      return;
    } else {
      next.add(friendId);
    }
    setSelectedIds(next);
  };

  const { data: requestCount = 0, refetch: refetchRequestCount } =
    useIncomingRequestCount();
  useRefreshOnFocus(refetchRequestCount);

  const segments: Segment<HubTab>[] = [
    { value: "friends", label: "Friends" },
    { value: "requests", label: "Requests", badge: requestCount },
  ];

  return (
    <View testID="screen-friends-hub" className="flex-1 bg-background">
      {selectedIds ? (
        <SelectionHeader
          count={picked.length}
          onClose={stopSelecting}
          testID="hub-selection-close"
        />
      ) : (
        <ScreenHeader title="Friends" />
      )}

      <View className="flex-row items-center gap-2 px-6 pt-3">
        <SegmentedControl
          segments={segments}
          value={tab}
          onValueChange={(next) => router.setParams({ tab: next })}
          className="flex-1"
          testID="hub-tabs"
        />
        <RoundButton
          icon="add"
          size="md"
          accessibilityLabel="Add friends"
          testID="hub-add"
          onPress={() => router.push("/friends/add")}
        />
      </View>

      {tab === "friends" && (
        <FriendsList
          selectedIds={selectedIds}
          onStartSelect={() => startSelecting()}
          onLongPressFriend={(friendId) => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            startSelecting(friendId);
          }}
          onToggle={handleToggle}
        />
      )}
      {tab === "requests" && <RequestsList />}

      {selectedIds && (
        <View className="px-6 py-3">
          <Button
            size="xl"
            disabled={picked.length === 0}
            testID="hub-create-group"
            onPress={() =>
              router.push({
                pathname: "/new-group/details",
                params: {
                  memberIds: JSON.stringify(
                    picked.map((friend) => friend.user.id),
                  ),
                },
              })
            }
          >
            <Text className="text-2xl">
              {picked.length > 0
                ? `Create group · ${picked.length}`
                : "Create group"}
            </Text>
          </Button>
        </View>
      )}
    </View>
  );
}
