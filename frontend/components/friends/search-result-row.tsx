import { Keyboard } from "react-native";
import { router } from "expo-router";
import { FriendRow } from "@/components/friends/friend-row";
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useSendFriendRequest,
} from "@/hooks/useFriendRequestMutations";
import { mutualFriendsSubtitle } from "@/lib/mutual-friends";
import { getProfileHref } from "@/lib/profile-link";
import type { UserSearchResultResponse } from "@/lib/types/api";
import { getFullName } from "@/lib/user-name";

export interface SearchResultRowProps {
  result: UserSearchResultResponse;
}

export function SearchResultRow({ result }: SearchResultRowProps) {
  const send = useSendFriendRequest();
  const accept = useAcceptFriendRequest();
  const cancel = useCancelFriendRequest();
  const { user } = result;
  const row = {
    name: getFullName(user),
    subtitle: mutualFriendsSubtitle(result),
    avatarUrl: user.avatarUrl,
    verified: user.verified,
    disabled: send.isPending || accept.isPending || cancel.isPending,
    onPress: () => {
      Keyboard.dismiss();
      router.push(getProfileHref(user.username));
    },
    testID: `result-${user.username}`,
  };

  switch (result.relationship) {
    case "NONE":
      return (
        <FriendRow variant="add" {...row} onAdd={() => send.mutate(user.id)} />
      );
    case "REQUESTED":
      return (
        <FriendRow
          variant="sent"
          label="Requested"
          {...row}
          onCancel={() => cancel.mutate(result.requestId)}
        />
      );
    case "INCOMING":
      return (
        <FriendRow
          variant="accept"
          {...row}
          onAccept={() => accept.mutate(result.requestId)}
        />
      );
    case "FRIENDS":
      return <FriendRow variant="friends" {...row} />;
    default:
      return result satisfies never;
  }
}
