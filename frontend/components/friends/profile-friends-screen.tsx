import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ProfileListNote } from "@/components/friends/profile-list-note";
import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";
import { UserList } from "@/components/friends/user-list";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { useProfileFriends } from "@/hooks/useProfileFriends";
import { useProfileScope } from "@/hooks/useProfileScope";
import { pickNewestAnswers, usePublicProfile } from "@/hooks/usePublicProfile";
import { AuthErrorCode, type PublicProfileResponse } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export function ProfileFriendsScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const scope = useProfileScope();
  const profileQuery = usePublicProfile(username);
  const profile = profileQuery.data;
  const friendsQuery = useProfileFriends(username);
  const { data: users, isPending, error, refetch } = friendsQuery;
  const answers = pickNewestAnswers(profileQuery, friendsQuery);
  const note = getNote(answers.profile, answers.listError);
  const isSelf = profile?.relationship === "SELF";
  const firstName = profile?.user.firstName;
  const title = isSelf
    ? "Your friends"
    : firstName
      ? `${firstName}'s friends`
      : "Friends";

  return (
    <View
      testID={`screen-profile-friends-${scope}`}
      className="flex-1 bg-background"
    >
      <ScreenHeader title={title} />

      {note ? (
        <ProfileListNote username={username}>{note}</ProfileListNote>
      ) : isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : !users ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-center">
            {getErrorMessage(error, "Couldn't load friends")}
          </Text>
          <Button onPress={() => refetch()} testID="profile-friends-retry">
            <Text>Retry</Text>
          </Button>
        </View>
      ) : (
        <UserList
          users={users}
          testID="profile-friends"
          emptyTitle="No friends yet"
          emptyDescription={
            isSelf
              ? "Your friends will show up here"
              : "Their friends will show up here"
          }
        />
      )}
    </View>
  );
}

function getNote(
  profile: PublicProfileResponse | null | undefined,
  listError: unknown,
) {
  if (
    profile === null ||
    isErrorCode(listError, AuthErrorCode.USER_NOT_FOUND)
  ) {
    return <ProfileUnavailableCard />;
  }
  if (
    profile?.previewOnly ||
    isErrorCode(listError, AuthErrorCode.PRIVATE_ACCOUNT)
  ) {
    return (
      <NoteCard
        className="self-stretch"
        title="This account is private"
        description="Become friends to see their friends"
      />
    );
  }
  if (
    profile?.friendsListVisible === false ||
    isErrorCode(listError, AuthErrorCode.FRIENDS_LIST_HIDDEN)
  ) {
    return (
      <NoteCard
        className="self-stretch"
        title="This friends list is hidden"
        description="Only they can see who their friends are"
      />
    );
  }
  return null;
}
