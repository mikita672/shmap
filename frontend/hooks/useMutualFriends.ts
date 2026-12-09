import { queryOptions, useQuery } from "@tanstack/react-query";
import { refreshProfileOnError } from "@/hooks/usePublicProfile";
import { getMutualFriends } from "@/lib/api/profiles";
import { AuthErrorCode } from "@/lib/types/api";
import { isErrorCode } from "@/lib/utils/error";

const FINAL_ERRORS = [AuthErrorCode.USER_NOT_FOUND];

export const mutualFriendsQueryOptions = (username: string) =>
  queryOptions({
    queryKey: ["profiles", username, "mutual-friends"],
    queryFn: async ({ client }) => {
      try {
        const { data } = await getMutualFriends(username);
        return data;
      } catch (error) {
        refreshProfileOnError(client, username, error);
        throw error;
      }
    },
    retry: (failureCount, error) =>
      !FINAL_ERRORS.some((code) => isErrorCode(error, code)) &&
      failureCount < 2,
  });

export function useMutualFriends(username: string, enabled = true) {
  return useQuery({ ...mutualFriendsQueryOptions(username), enabled });
}
