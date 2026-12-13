import { screen } from "@testing-library/react-native";
import { useLocalSearchParams } from "expo-router";

import ProfileLinkScreen from "@/app/u/[username]";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

function openLink(username: string, isAuthenticated: boolean) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ username });
  return renderWithProviders(<ProfileLinkScreen />, {
    auth: { isAuthenticated },
  });
}

describe("app/u/[username] (profile share link)", () => {
  it("opens the profile in the Friends tab when signed in", async () => {
    const { auth } = await openLink("anna", true);

    const redirect = screen.getByTestId("redirect");
    expect(redirect).toHaveProp("href", {
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
    expect(redirect).toHaveProp("withAnchor", true);
    expect(auth.setPendingLink).not.toHaveBeenCalled();
  });

  it("normalizes the username from the link", async () => {
    await openLink("  Anna.Nowak ", true);

    expect(screen.getByTestId("redirect")).toHaveProp("href", {
      pathname: "/friends/profile/[username]",
      params: { username: "anna.nowak" },
    });
  });

  it("remembers the profile and sends a signed-out user to login", async () => {
    const { auth } = await openLink("Anna", false);

    expect(screen.getByTestId("redirect")).toHaveProp("href", "/login");
    expect(auth.setPendingLink).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it.each([
    ["too short", "ab"],
    ["invalid characters", "anna!"],
    ["empty", ""],
  ])("goes home for an invalid username (%s)", async (_case, username) => {
    for (const isAuthenticated of [true, false]) {
      const { auth, unmount } = await openLink(username, isAuthenticated);

      expect(screen.getByTestId("redirect")).toHaveProp("href", "/");
      expect(auth.setPendingLink).not.toHaveBeenCalled();
      await unmount();
    }
  });
});
