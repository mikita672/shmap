import type { FriendResponse } from "@/lib/types/api";

export function pickedFriends(
  friends: FriendResponse[] | undefined,
  ids: Iterable<number>,
): FriendResponse[] {
  if (!friends) {
    return [];
  }
  const friendsById = new Map(
    friends.map((friend) => [friend.user.id, friend]),
  );
  const picked: FriendResponse[] = [];
  for (const id of ids) {
    const friend = friendsById.get(id);
    if (friend) {
      picked.push(friend);
    }
  }
  return picked;
}
