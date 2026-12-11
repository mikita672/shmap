import Route from "@/app/(tabs)/friends/profile/[username]/friends";
import { ProfileFriendsScreen } from "@/components/friends/profile-friends-screen";

describe("app/(tabs)/friends/profile/[username]/friends", () => {
  it("renders the shared ProfileFriendsScreen", () => {
    expect(Route).toBe(ProfileFriendsScreen);
  });
});
