import { router } from "expo-router";
import { FriendRow } from "@/components/friends/friend-row";
import { useCancelFriendRequest } from "@/hooks/useFriendRequestMutations";
import { getProfileHref } from "@/lib/profile-link";
import type { FriendRequestResponse } from "@/lib/types/api";
import { getFullName } from "@/lib/user-name";

export interface SentRequestRowProps {
  request: FriendRequestResponse;
}

export function SentRequestRow({ request }: SentRequestRowProps) {
  const cancel = useCancelFriendRequest();
  const { user } = request;

  return (
    <FriendRow
      variant="sent"
      name={getFullName(user)}
      subtitle={`@${user.username}`}
      avatarUrl={user.avatarUrl}
      verified={user.verified}
      disabled={cancel.isPending}
      onPress={() => router.push(getProfileHref(user.username))}
      onCancel={() => cancel.mutate(request.id)}
      testID={`sent-${user.username}`}
    />
  );
}
