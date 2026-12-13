import Route from "@/app/(tabs)/friends/profile/[username]/index";
import { UserProfileScreen } from "@/components/friends/user-profile-screen";

describe("app/(tabs)/friends/profile/[username]/index", () => {
  it("renders the shared UserProfileScreen", () => {
    expect(Route).toBe(UserProfileScreen);
  });
});
