import { useMemo } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";
import { RouteCardList } from "@/components/routes/route-card-list";
import { NoteCard } from "@/components/ui/note-card";
import { ScreenHeader } from "@/components/ui/screen-header";
import {
  profileRoutesQueryOptions,
  useProfileRoutes,
} from "@/hooks/useProfileRoutes";
import {
  publicProfileQueryOptions,
  usePublicProfile,
} from "@/hooks/usePublicProfile";
import { AuthErrorCode, type PublicProfileResponse } from "@/lib/types/api";
import { isErrorCode } from "@/lib/utils/error";

export function ProfileRoutesScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { data: profile, dataUpdatedAt: profileUpdatedAt } =
    usePublicProfile(username);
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

  const { data, dataUpdatedAt, error } = query;
  const note = getNote(
    profileUpdatedAt >= dataUpdatedAt ? profile : undefined,
    Boolean(data),
    error,
  );

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={title} />

      {note ? (
        <View className="flex-1 justify-center px-6">{note}</View>
      ) : (
        <RouteCardList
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
  hasRoutes: boolean,
  error: unknown,
) {
  const listSays = (code: AuthErrorCode) =>
    !hasRoutes && isErrorCode(error, code);

  if (profile === null || listSays(AuthErrorCode.USER_NOT_FOUND)) {
    return <ProfileUnavailableCard />;
  }
  if (profile?.previewOnly || listSays(AuthErrorCode.PRIVATE_ACCOUNT)) {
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
