import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { FriendActions } from "@/components/friends/friend-actions";
import { FriendActionsMenu } from "@/components/friends/friend-actions-menu";
import { MutualFriendsPreview } from "@/components/friends/mutual-friends-preview";
import { ProfileStats } from "@/components/friends/profile-stats";
import { RelationshipButton } from "@/components/friends/relationship-button";
import { AchievementsCard } from "@/components/profile/achievements-card";
import { VerifiedPopup } from "@/components/profile/verified-popup";
import { Avatar } from "@/components/ui/avatar";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { RefreshControl } from "@/components/ui/refresh-control";
import { RoundButton } from "@/components/ui/round-button";
import { Text } from "@/components/ui/text";
import { VerifiedTick } from "@/components/ui/verified-tick";
import { useFriendActionsMenu } from "@/hooks/useFriendActionsMenu";
import { useMutualFriends } from "@/hooks/useMutualFriends";
import { useProfileAchievements } from "@/hooks/useProfileAchievements";
import { useProfileScope } from "@/hooks/useProfileScope";
import {
  usePublicProfile,
  useRefetchInvalidatedProfile,
} from "@/hooks/usePublicProfile";
import { useRefreshByUser } from "@/hooks/useRefreshByUser";
import { buildAchievementSeries } from "@/lib/achievements";
import { formatMonthYear } from "@/lib/format-date";
import { buildProfileStats } from "@/lib/profile-stats";
import {
  getMutualFriendsHref,
  getProfileFriendsHref,
  getProfileRoutesHref,
} from "@/lib/profile-link";
import { AuthErrorCode } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export function UserProfileScreen() {
  const insets = useSafeAreaInsets();
  const { username } = useLocalSearchParams<{ username: string }>();
  const [verifiedPopupVisible, setVerifiedPopupVisible] = useState(false);
  const {
    data: profile,
    isPending,
    error,
    refetch,
  } = usePublicProfile(username);
  useRefetchInvalidatedProfile(username);
  const { data: achievements } = useProfileAchievements(
    username,
    Boolean(profile) &&
      !profile?.previewOnly &&
      profile?.relationship !== "SELF",
  );
  const { data: mutualFriends } = useMutualFriends(
    username,
    (profile?.mutualFriendsCount ?? 0) > 0,
  );
  const queryClient = useQueryClient();
  const { isRefetchingByUser, refetchByUser } = useRefreshByUser(() =>
    queryClient.invalidateQueries({ queryKey: ["profiles", username] }),
  );
  const menu = useFriendActionsMenu();
  const scope = useProfileScope();
  const top = Math.max(insets.top + 8, 48);

  if (profile?.relationship === "SELF") {
    return <Redirect href="/profile" />;
  }

  return (
    <View className="flex-1 bg-background">
      <View
        className="pointer-events-box-none absolute left-6 right-6 z-10 flex-row items-center justify-between"
        style={{ top }}
      >
        <BackButton className="relative" />
        {profile && (
          <RoundButton
            icon="more-vert"
            accessibilityLabel={`More actions for ${profile.user.firstName} ${profile.user.lastName}`}
            onPress={() =>
              menu.open({
                user: profile.user,
                isFriend: profile.relationship === "FRIENDS",
                favorite: profile.favorite,
                muted: profile.muted,
              })
            }
          />
        )}
      </View>

      {isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : !profile ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          {isErrorCode(error, AuthErrorCode.USER_NOT_FOUND) ? (
            <NoteCard
              className="self-stretch"
              title="This profile isn't available"
              description="The account may have been deleted, or the link is broken"
            />
          ) : (
            <>
              <Text className="text-center">
                {getErrorMessage(error, "Couldn't load this profile")}
              </Text>
              <Button onPress={() => refetch()}>
                <Text>Retry</Text>
              </Button>
            </>
          )}
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow"
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingByUser}
              onRefresh={refetchByUser}
              progressViewOffset={top}
              className="bg-action text-secondary"
            />
          }
        >
          <View className="items-center gap-4 px-6" style={{ paddingTop: top }}>
            <Avatar uri={profile.user.avatarUrl} size={150} />

            <View className="items-center gap-1 self-stretch">
              <View className="flex-row items-center justify-center gap-2 self-stretch">
                <Text className="shrink text-center text-[28px] leading-9 tracking-[0.5px] text-action-foreground">
                  {profile.user.firstName} {profile.user.lastName}
                </Text>
                {profile.user.verified && (
                  <VerifiedTick onPress={() => setVerifiedPopupVisible(true)} />
                )}
              </View>
              <Text className="text-center leading-6 tracking-[0.5px] text-secondary">
                @{profile.user.username}
              </Text>
            </View>

            {profile.bio ? (
              <Text className="text-center leading-6 tracking-[0.5px] text-action-foreground">
                {profile.bio}
              </Text>
            ) : null}

            {!profile.previewOnly && (
              <ProfileStats
                className="self-stretch"
                stats={buildProfileStats({
                  routesCount: profile.routesCount,
                  distanceMeters: profile.distanceMeters,
                  friendsCount: profile.friendsCount,
                  onRoutesPress: () =>
                    router.push(getProfileRoutesHref(username, scope)),
                  onFriendsPress: profile.friendsListVisible
                    ? () => router.push(getProfileFriendsHref(username, scope))
                    : undefined,
                })}
              />
            )}

            {!profile.previewOnly && achievements && (
              <AchievementsCard
                className="self-stretch"
                summary={buildAchievementSeries(achievements, false)}
              />
            )}

            {(profile.friendsSince || profile.mutualFriendsCount > 0) && (
              <View className="items-center gap-2 self-stretch">
                {profile.friendsSince && (
                  <Text className="text-center text-sm leading-5 tracking-[0.5px] text-secondary">
                    Friends since {formatMonthYear(profile.friendsSince)}
                  </Text>
                )}
                {profile.mutualFriendsCount > 0 && (
                  <MutualFriendsPreview
                    count={profile.mutualFriendsCount}
                    users={mutualFriends}
                    onPress={() =>
                      router.push(getMutualFriendsHref(username, scope))
                    }
                  />
                )}
              </View>
            )}

            {profile.previewOnly && (
              <NoteCard
                className="self-stretch"
                title="This account is private"
                description="Become friends to see their routes, stats and friends"
              />
            )}
          </View>

          <View className="mt-auto px-6 pb-4 pt-6">
            {profile.relationship === "FRIENDS" ? (
              <FriendActions
                friendId={profile.user.id}
                favorite={profile.favorite}
              />
            ) : (
              <RelationshipButton profile={profile} />
            )}
          </View>
        </ScrollView>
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

      {profile?.user.verified && (
        <VerifiedPopup
          visible={verifiedPopupVisible}
          fullName={`${profile.user.firstName} ${profile.user.lastName}`}
          onClose={() => setVerifiedPopupVisible(false)}
        />
      )}
    </View>
  );
}
