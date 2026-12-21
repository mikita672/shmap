import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ProfileListNote } from "@/components/friends/profile-list-note";
import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";
import { UserList } from "@/components/friends/user-list";
import { Button } from "@/components/ui/button";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { useMutualFriends } from "@/hooks/useMutualFriends";
import { useProfileScope } from "@/hooks/useProfileScope";
import { pickNewestAnswers, usePublicProfile } from "@/hooks/usePublicProfile";
import { AuthErrorCode } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export function MutualFriendsScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const scope = useProfileScope();
  const profileQuery = usePublicProfile(username);
  const mutualQuery = useMutualFriends(username);
  const { data: users, isPending, error, refetch } = mutualQuery;
  const answers = pickNewestAnswers(profileQuery, mutualQuery);
  const isUnavailable =
    answers.profile === null ||
    isErrorCode(answers.listError, AuthErrorCode.USER_NOT_FOUND);

  return (
    <View
      testID={`screen-mutual-friends-${scope}`}
      className="flex-1 bg-background"
    >
      <ScreenHeader title="Mutual friends" />

      {isUnavailable ? (
        <ProfileListNote username={username}>
          <ProfileUnavailableCard />
        </ProfileListNote>
      ) : isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : !users ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-center">
            {getErrorMessage(error, "Couldn't load mutual friends")}
          </Text>
          <Button onPress={() => refetch()} testID="mutual-friends-retry">
            <Text>Retry</Text>
          </Button>
        </View>
      ) : (
        <UserList
          users={users}
          emptyTitle="No mutual friends"
          emptyDescription="You don't share any friends yet"
          testID="mutual-friends"
        />
      )}
    </View>
  );
}
