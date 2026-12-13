import Route from "@/app/user/[username]/mutual-friends";
import { MutualFriendsScreen } from "@/components/friends/mutual-friends-screen";

describe("app/user/[username]/mutual-friends", () => {
  it("renders the shared MutualFriendsScreen", () => {
    expect(Route).toBe(MutualFriendsScreen);
  });
});
