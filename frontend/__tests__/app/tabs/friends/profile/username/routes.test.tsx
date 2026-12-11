import Route from "@/app/(tabs)/friends/profile/[username]/routes";
import { ProfileRoutesScreen } from "@/components/friends/profile-routes-screen";

describe("app/(tabs)/friends/profile/[username]/routes", () => {
  it("renders the shared ProfileRoutesScreen", () => {
    expect(Route).toBe(ProfileRoutesScreen);
  });
});
