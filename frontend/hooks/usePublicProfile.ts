import { useCallback } from "react";
import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { profileAchievementsQueryOptions } from "@/hooks/useProfileAchievements";
import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";
import { getPublicProfile } from "@/lib/api/profiles";
import { AuthErrorCode, type PublicProfileResponse } from "@/lib/types/api";
import { isErrorCode } from "@/lib/utils/error";

const PROFILE_STALE_TIME_MS = 5 * 60_000;

export const publicProfileQueryOptions = (username: string) =>
  queryOptions({
    queryKey: ["profiles", username],
    queryFn: async () => {
      try {
        const { data } = await getPublicProfile(username);
        return data;
      } catch (error) {
        if (isErrorCode(error, AuthErrorCode.USER_NOT_FOUND)) return null;
        throw error;
      }
    },
    staleTime: (query) =>
      query.state.data === null ? 0 : PROFILE_STALE_TIME_MS,
    enabled: Boolean(username),
  });

export function usePublicProfile(username: string) {
  return useQuery(publicProfileQueryOptions(username));
}

const PROFILE_CHANGED_ERRORS = [
  AuthErrorCode.USER_NOT_FOUND,
  AuthErrorCode.PRIVATE_ACCOUNT,
  AuthErrorCode.FRIENDS_LIST_HIDDEN,
];

export function refreshProfileOnError(
  client: QueryClient,
  username: string,
  error: unknown,
) {
  if (!PROFILE_CHANGED_ERRORS.some((code) => isErrorCode(error, code))) return;
  void client.invalidateQueries(
    { queryKey: publicProfileQueryOptions(username).queryKey, exact: true },
    { cancelRefetch: false },
  );
}

interface ProfileAnswer {
  data: PublicProfileResponse | null | undefined;
  dataUpdatedAt: number;
}

interface ListAnswer {
  dataUpdatedAt: number;
  error: unknown;
  errorUpdatedAt: number;
}

export function pickNewestAnswers(profile: ProfileAnswer, list: ListAnswer) {
  return {
    profile:
      profile.dataUpdatedAt >= list.dataUpdatedAt ? profile.data : undefined,
    listError:
      list.error && list.errorUpdatedAt >= profile.dataUpdatedAt
        ? list.error
        : null,
  };
}

export function markProfilesStale(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: ["profiles"],
    refetchType: "none",
  });
}

export function useRefetchInvalidatedProfile(username: string) {
  const queryClient = useQueryClient();
  useRefreshOnFocus(
    useCallback(
      () =>
        Promise.all(
          [
            publicProfileQueryOptions(username).queryKey,
            profileAchievementsQueryOptions(username).queryKey,
          ].map((queryKey) =>
            queryClient.refetchQueries({
              queryKey,
              exact: true,
              predicate: (query) => query.state.isInvalidated,
            }),
          ),
        ),
      [queryClient, username],
    ),
  );
}
