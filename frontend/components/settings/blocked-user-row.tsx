import { FriendRow } from "@/components/friends/friend-row";
import { useUnblockUser } from "@/hooks/useBlockMutations";
import type { BlockedUserResponse } from "@/lib/types/api";
import { getFullName } from "@/lib/user-name";

export interface BlockedUserRowProps {
  blocked: BlockedUserResponse;
}

export function BlockedUserRow({ blocked }: BlockedUserRowProps) {
  const unblock = useUnblockUser();
  const { user } = blocked;

  return (
    <FriendRow
      variant="unblock"
      name={getFullName(user)}
      subtitle={`@${user.username}`}
      avatarUrl={user.avatarUrl}
      verified={user.verified}
      disabled={unblock.isPending}
      onUnblock={() => unblock.mutate(user)}
      testID={`blocked-${user.username}`}
    />
  );
}
