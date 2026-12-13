import Route from "@/app/(tabs)/friends/profile/[username]/mutual-friends";
import { MutualFriendsScreen } from "@/components/friends/mutual-friends-screen";

describe("app/(tabs)/friends/profile/[username]/mutual-friends", () => {
  it("renders the shared MutualFriendsScreen", () => {
    expect(Route).toBe(MutualFriendsScreen);
  });
});
