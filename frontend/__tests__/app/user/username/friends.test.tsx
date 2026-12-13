import Route from "@/app/user/[username]/friends";
import { ProfileFriendsScreen } from "@/components/friends/profile-friends-screen";

describe("app/user/[username]/friends", () => {
  it("renders the shared ProfileFriendsScreen", () => {
    expect(Route).toBe(ProfileFriendsScreen);
  });
});
