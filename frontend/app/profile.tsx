import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { toast } from "sonner-native";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { EditableAvatar } from "@/components/profile/editable-avatar";
import { ProfileInfo } from "@/components/profile/profile-info";
import { ChangeAvatarSheet } from "@/components/profile/change-avatar-sheet";
import { ProfileStats } from "@/components/friends/profile-stats";
import { LoadError } from "@/components/ui/load-error";
import { ProfileActions } from "@/components/profile/profile-actions";
import { ProfileQrModal } from "@/components/profile/profile-qr-modal";
import { VerifiedPopup } from "@/components/profile/verified-popup";
import { AchievementsCard } from "@/components/profile/achievements-card";
import { useAvatarActions } from "@/hooks/useAvatarActions";
import { useProfile } from "@/hooks/useProfile";
import { useProfileAchievements } from "@/hooks/useProfileAchievements";
import {
  usePublicProfile,
  useRefetchInvalidatedProfile,
} from "@/hooks/usePublicProfile";
import { buildAchievementSeries } from "@/lib/achievements";
import { buildProfileStats } from "@/lib/profile-stats";
import {
  getProfileFriendsHref,
  getProfileRoutesHref,
  shareProfile,
} from "@/lib/profile-link";
import { getFullName } from "@/lib/user-name";
import { getErrorMessage } from "@/lib/utils/error";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { data: profile, isPending, error, refetch } = useProfile();
  const username = profile?.username ?? "";
  const {
    data: publicProfile,
    error: statsError,
    refetch: refetchStats,
  } = usePublicProfile(username);
  useRefetchInvalidatedProfile(username);
  const {
    data: achievements,
    error: achievementsError,
    refetch: refetchAchievements,
  } = useProfileAchievements(username);
  const avatar = useAvatarActions();
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [verifiedPopupVisible, setVerifiedPopupVisible] = useState(false);

  if (isPending) {
    return (
      <View className="flex-1 justify-center items-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View className="flex-1 justify-center items-center gap-4 px-6 bg-background">
        <BackButton
          className="absolute left-6"
          style={{ top: Math.max(insets.top + 8, 48) }}
        />
        <Text className="text-center">
          {getErrorMessage(error, "Couldn't load your profile")}
        </Text>
        <Button testID="profile-retry" onPress={() => refetch()}>
          <Text>Retry</Text>
        </Button>
      </View>
    );
  }

  const handleShareProfile = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await shareProfile(profile.username);
    } catch {
      toast.error("Couldn't open the share dialog");
    }
  };

  return (
    <View testID="screen-profile" className="flex-1 bg-background">
      <BackButton
        testID="profile-back"
        className="absolute left-6 z-10"
        style={{ top: Math.max(insets.top + 8, 48) }}
      />

      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top + 8, 48) + 40,
        }}
      >
        <EditableAvatar
          testID="profile-avatar"
          uri={profile.avatarUrl}
          isLoading={avatar.isPending}
          onEdit={() => setAvatarSheetVisible(true)}
        />

        <ProfileInfo
          username={profile.username}
          email={profile.email}
          verified={profile.verified}
          onVerifiedPress={() => setVerifiedPopupVisible(true)}
          className="mt-4"
        />

        {publicProfile ? (
          <ProfileStats
            testID="profile-stats"
            className="mx-6 mt-6"
            stats={buildProfileStats({
              routesCount: publicProfile.routesCount,
              distanceMeters: publicProfile.distanceMeters,
              friendsCount: publicProfile.friendsCount,
              onRoutesPress: () =>
                router.push(getProfileRoutesHref(profile.username, "root")),
              onFriendsPress: () =>
                router.push(getProfileFriendsHref(profile.username, "root")),
            })}
          />
        ) : statsError ? (
          <View className="mx-6 mt-6">
            <LoadError
              testID="profile-stats-retry"
              message={getErrorMessage(statsError, "Couldn't load your stats")}
              onRetry={() => refetchStats()}
            />
          </View>
        ) : null}

        {achievements ? (
          <AchievementsCard
            className="mx-6 mt-3"
            summary={buildAchievementSeries(achievements, true)}
          />
        ) : achievementsError ? (
          <View className="mx-6 mt-3">
            <LoadError
              testID="profile-achievements-retry"
              message={getErrorMessage(
                achievementsError,
                "Couldn't load your achievements",
              )}
              onRetry={() => refetchAchievements()}
            />
          </View>
        ) : null}

        <ProfileActions
          className="mt-auto px-6 pt-5"
          style={{ paddingBottom: insets.bottom + 24 }}
          onOpenSettings={() => router.push("/settings")}
          onEditProfile={() => router.push("/edit-profile")}
          onShareProfile={handleShareProfile}
          onShowQrCode={() => setQrModalVisible(true)}
        />
      </ScrollView>

      <ProfileQrModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        profile={profile}
      />

      {profile.verified && (
        <VerifiedPopup
          visible={verifiedPopupVisible}
          fullName={getFullName(profile)}
          onClose={() => setVerifiedPopupVisible(false)}
        />
      )}

      <ChangeAvatarSheet
        visible={avatarSheetVisible}
        onClose={() => setAvatarSheetVisible(false)}
        onPickImage={avatar.pickImage}
        onRemove={avatar.remove}
        hasCurrentAvatar={Boolean(profile.avatarUrl)}
      />
    </View>
  );
}
