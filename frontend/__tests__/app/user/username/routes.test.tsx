import Route from "@/app/user/[username]/routes";
import { ProfileRoutesScreen } from "@/components/friends/profile-routes-screen";

describe("app/user/[username]/routes", () => {
  it("renders the shared ProfileRoutesScreen", () => {
    expect(Route).toBe(ProfileRoutesScreen);
  });
});
