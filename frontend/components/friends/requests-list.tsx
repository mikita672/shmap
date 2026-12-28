import { ActivityIndicator, SectionList, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityItem } from "@/components/friends/activity-item";
import { IncomingRequestRow } from "@/components/friends/incoming-request-row";
import { SentRequestRow } from "@/components/friends/sent-request-row";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { RefreshControl } from "@/components/ui/refresh-control";
import { SectionLabel } from "@/components/ui/section-label";
import { Text } from "@/components/ui/text";
import {
  friendActivityQueryOptions,
  useFriendActivity,
} from "@/hooks/useFriendActivity";
import { useIncomingRequests } from "@/hooks/useIncomingRequests";
import { useRefreshByUser } from "@/hooks/useRefreshByUser";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";
import { useSentRequests } from "@/hooks/useSentRequests";
import { getProfileHref } from "@/lib/profile-link";
import { formatTimeAgo } from "@/lib/time-ago";
import type {
  FriendActivityResponse,
  FriendActivityType,
  FriendRequestResponse,
} from "@/lib/types/api";
import { getFullName } from "@/lib/user-name";
import { getErrorMessage } from "@/lib/utils/error";

type RequestsRow =
  | { key: string; kind: "incoming"; request: FriendRequestResponse }
  | { key: string; kind: "sent"; request: FriendRequestResponse }
  | { key: string; kind: "activity"; activity: FriendActivityResponse };

interface RequestsSection {
  key: string;
  title: string;
  data: RequestsRow[];
}

const ACTIVITY_ACTIONS: Record<FriendActivityType, string> = {
  REQUEST_ACCEPTED: "accepted your request",
  NEW_FRIENDSHIP: "is now your friend",
};

export function RequestsList() {
  const queryClient = useQueryClient();
  const incoming = useIncomingRequests();
  const sent = useSentRequests();
  const activity = useFriendActivity();
  useRefreshOnFocus(incoming.refetch);
  useRefreshOnFocus(sent.refetch);
  useRefreshOnFocus(activity.refetch);

  const refreshAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["friend-requests"] }),
      queryClient.invalidateQueries({
        queryKey: friendActivityQueryOptions.queryKey,
      }),
    ]);
  const { isRefetchingByUser, refetchByUser } = useRefreshByUser(refreshAll);

  if (incoming.isPending || sent.isPending || activity.isPending) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!incoming.data || !sent.data || !activity.data) {
    return (
      <View className="flex-1 items-center justify-center gap-4 px-6">
        <Text className="text-center">
          {getErrorMessage(
            incoming.error ?? sent.error ?? activity.error,
            "Couldn't load your requests",
          )}
        </Text>
        <Button onPress={() => refreshAll()} testID="requests-retry">
          <Text>Retry</Text>
        </Button>
      </View>
    );
  }

  const sections: RequestsSection[] = [
    {
      key: "incoming",
      title: `Incoming · ${incoming.data.length}`,
      data: incoming.data.map((request) => ({
        key: `incoming-${request.id}`,
        kind: "incoming",
        request,
      })),
    },
    {
      key: "sent",
      title: `Sent · ${sent.data.length}`,
      data: sent.data.map((request) => ({
        key: `sent-${request.id}`,
        kind: "sent",
        request,
      })),
    },
    {
      key: "activity",
      title: "Recent activity",
      data: activity.data.map((item) => ({
        key: `activity-${item.id}`,
        kind: "activity",
        activity: item,
      })),
    },
  ];

  return (
    <SectionList
      sections={sections.filter((section) => section.data.length > 0)}
      keyExtractor={(row) => row.key}
      renderItem={({ item }) => (
        <RequestsListRow row={item} now={activity.dataUpdatedAt} />
      )}
      renderSectionHeader={({ section }) => (
        <SectionLabel title={section.title} className="pb-2 pt-4" />
      )}
      stickySectionHeadersEnabled={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefetchingByUser}
          onRefresh={refetchByUser}
          className="bg-action text-secondary"
          testID="requests-refresh"
        />
      }
      ItemSeparatorComponent={RowGap}
      ListEmptyComponent={
        <NoteCard
          title="No requests yet"
          description="Friend requests you get and send will show up here."
          className="mt-4"
        />
      }
      contentContainerClassName="px-6 pb-6"
    />
  );
}

interface RequestsListRowProps {
  row: RequestsRow;
  now: number;
}

function RequestsListRow({ row, now }: RequestsListRowProps) {
  switch (row.kind) {
    case "incoming":
      return <IncomingRequestRow request={row.request} />;
    case "sent":
      return <SentRequestRow request={row.request} />;
    case "activity": {
      const { user, type, createdAt } = row.activity;
      return (
        <ActivityItem
          name={getFullName(user)}
          action={ACTIVITY_ACTIONS[type]}
          time={formatTimeAgo(createdAt, now)}
          avatarUrl={user.avatarUrl}
          onPress={() => router.push(getProfileHref(user.username))}
          testID={`activity-${user.username}`}
        />
      );
    }
    default:
      return row satisfies never;
  }
}

function RowGap() {
  return <View className="h-2" />;
}
