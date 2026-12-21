import { useMemo } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { ProfileListNote } from "@/components/friends/profile-list-note";
import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";
import { RouteCardList } from "@/components/routes/route-card-list";
import { NoteCard } from "@/components/ui/note-card";
import { ScreenHeader } from "@/components/ui/screen-header";
import {
  profileRoutesQueryOptions,
  useProfileRoutes,
} from "@/hooks/useProfileRoutes";
import { useProfileScope } from "@/hooks/useProfileScope";
import {
  pickNewestAnswers,
  publicProfileQueryOptions,
  usePublicProfile,
} from "@/hooks/usePublicProfile";
import { AuthErrorCode, type PublicProfileResponse } from "@/lib/types/api";
import { isErrorCode } from "@/lib/utils/error";

export function ProfileRoutesScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const scope = useProfileScope();
  const profileQuery = usePublicProfile(username);
  const profile = profileQuery.data;
  const queryClient = useQueryClient();
  const query = useProfileRoutes(username);
  const queryKey = useMemo(
    () => profileRoutesQueryOptions(username).queryKey,
    [username],
  );

  const isSelf = profile?.relationship === "SELF";
  const firstName = profile?.user.firstName;
  const title = isSelf
    ? "Your routes"
    : firstName
      ? `${firstName}'s routes`
      : "Routes";

  const answers = pickNewestAnswers(profileQuery, query);
  const note = getNote(answers.profile, answers.listError);

  return (
    <View
      testID={`screen-profile-routes-${scope}`}
      className="flex-1 bg-background"
    >
      <ScreenHeader title={title} />

      {note ? (
        <ProfileListNote username={username}>{note}</ProfileListNote>
      ) : (
        <RouteCardList
          testID="profile-routes"
          query={query}
          queryKey={queryKey}
          errorMessage="Couldn't load routes"
          onRefreshed={() =>
            queryClient.invalidateQueries({
              queryKey: publicProfileQueryOptions(username).queryKey,
              exact: true,
            })
          }
          empty={
            <NoteCard
              title="No routes yet"
              description={
                isSelf
                  ? "Routes you mark as done show up here"
                  : firstName
                    ? `Routes ${firstName} finishes and shares with you show up here`
                    : "Routes they finish and share with you show up here"
              }
            />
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
        description="Become friends to see their routes"
      />
    );
  }
  return null;
}
