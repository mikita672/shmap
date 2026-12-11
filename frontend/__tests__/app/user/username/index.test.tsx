import Route from "@/app/user/[username]/index";
import { UserProfileScreen } from "@/components/friends/user-profile-screen";

describe("app/user/[username]/index", () => {
  it("renders the shared UserProfileScreen", () => {
    expect(Route).toBe(UserProfileScreen);
  });
});
