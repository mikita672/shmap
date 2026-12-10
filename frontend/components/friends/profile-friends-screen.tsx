import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";
import { UserList } from "@/components/friends/user-list";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { useProfileFriends } from "@/hooks/useProfileFriends";
import { usePublicProfile } from "@/hooks/usePublicProfile";
import { AuthErrorCode, type PublicProfileResponse } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export function ProfileFriendsScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { data: profile, dataUpdatedAt: profileUpdatedAt } =
    usePublicProfile(username);
  const {
    data: users,
    dataUpdatedAt: usersUpdatedAt,
    isPending,
    error,
    refetch,
  } = useProfileFriends(username);
  const note = getNote(
    profileUpdatedAt >= usersUpdatedAt ? profile : undefined,
    Boolean(users),
    error,
  );
  const isSelf = profile?.relationship === "SELF";
  const firstName = profile?.user.firstName;
  const title = isSelf
    ? "Your friends"
    : firstName
      ? `${firstName}'s friends`
      : "Friends";

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={title} />

      {note ? (
        <View className="flex-1 justify-center px-6">{note}</View>
      ) : isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : !users ? (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-center">
            {getErrorMessage(error, "Couldn't load friends")}
          </Text>
          <Button onPress={() => refetch()}>
            <Text>Retry</Text>
          </Button>
        </View>
      ) : (
        <UserList
          users={users}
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
  hasUsers: boolean,
  error: unknown,
) {
  const listSays = (code: AuthErrorCode) =>
    !hasUsers && isErrorCode(error, code);

  if (profile === null || listSays(AuthErrorCode.USER_NOT_FOUND)) {
    return <ProfileUnavailableCard />;
  }
  if (profile?.previewOnly || listSays(AuthErrorCode.PRIVATE_ACCOUNT)) {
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
    listSays(AuthErrorCode.FRIENDS_LIST_HIDDEN)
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
