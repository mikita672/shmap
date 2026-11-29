import { queryOptions, useQuery } from "@tanstack/react-query";
import { getProfileAchievements } from "@/lib/api/profiles";
import { AuthErrorCode } from "@/lib/types/api";
import { isErrorCode } from "@/lib/utils/error";

const FINAL_ERRORS = [
  AuthErrorCode.PRIVATE_ACCOUNT,
  AuthErrorCode.USER_NOT_FOUND,
];

export const profileAchievementsQueryOptions = (username: string) =>
  queryOptions({
    queryKey: ["profiles", username, "achievements"],
    queryFn: async () => {
      const { data } = await getProfileAchievements(username);
      return data;
    },
    retry: (failureCount, error) =>
      !FINAL_ERRORS.some((code) => isErrorCode(error, code)) &&
      failureCount < 2,
  });

export function useProfileAchievements(username: string, enabled = true) {
  return useQuery({
    ...profileAchievementsQueryOptions(username),
    enabled: enabled && Boolean(username),
  });
}
