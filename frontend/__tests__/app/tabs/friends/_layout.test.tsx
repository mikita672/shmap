import { act } from "@testing-library/react-native";
import { Text } from "react-native";
import { router } from "expo-router";

import * as FriendsLayout from "@/app/(tabs)/friends/_layout";
import { renderRouter, screen } from "@/test/router";

function Feed() {
  return <Text>Feed screen</Text>;
}

function Hub() {
  return <Text>Hub screen</Text>;
}

describe("app/(tabs)/friends/_layout", () => {
  it("anchors the stack on the feed", () => {
    expect(FriendsLayout.unstable_settings).toEqual({ anchor: "index" });
  });

  it("opens a deep link above the feed, without a header", async () => {
    const view = await renderRouter(
      {
        "friends/_layout": FriendsLayout,
        "friends/index": Feed,
        "friends/hub": Hub,
      },
      { initialUrl: "/friends/hub" },
    );

    expect(view).toHavePathname("/friends/hub");
    expect(screen.getByText("Hub screen")).toBeOnTheScreen();
    expect(screen.queryByText("hub")).not.toBeOnTheScreen();

    await act(async () => router.back());

    expect(view).toHavePathname("/friends");
    expect(screen.getByText("Feed screen")).toBeOnTheScreen();
    expect(screen.queryByText("index")).not.toBeOnTheScreen();
  });
});
