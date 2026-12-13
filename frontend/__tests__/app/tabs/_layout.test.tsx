import React from "react";
import { Text } from "react-native";
import { act, fireEvent, within } from "@testing-library/react-native";
import { router, Stack, usePathname, type Href } from "expo-router";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";

import { renderRouter, screen } from "@/test/router";
import { axiosResponse } from "@/test/fixtures";
import {
  createAuthValue,
  createTestQueryClient,
  createThemeValue,
  type AuthContextValue,
} from "@/test/utils";
import TabsLayout from "@/app/(tabs)/_layout";
import { getUnreadChatCount } from "@/lib/api/chats";
import { getProfileHref } from "@/lib/profile-link";
import { AuthContext } from "@/providers/AuthProvider";
import { ThemeContext } from "@/providers/ThemeProvider";

jest.mock("@/lib/api/chats");
// Icon fonts never load under Jest, so vector icons render empty text. Render the icon name
// as a testID instead to see which icon a tab shows.
jest.mock("@expo/vector-icons", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  return {
    Ionicons: ({ name }: { name: string }) => <View testID={`icon:${name}`} />,
  };
});

function Screen({ label }: { label: string }) {
  return <Text>{`${label} ${usePathname()}`}</Text>;
}

const friendsLayout = Object.assign(
  () => <Stack screenOptions={{ headerShown: false }} />,
  {
    unstable_settings: { anchor: "index" },
  },
);

async function renderTabs({
  auth = {},
  initialUrl = "/map",
  queryClient = createTestQueryClient(),
}: {
  auth?: Partial<AuthContextValue>;
  initialUrl?: string;
  queryClient?: QueryClient;
} = {}) {
  const authValue = createAuthValue(auth);
  const themeValue = createThemeValue();
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ThemeContext.Provider value={themeValue}>
          <AuthContext.Provider value={authValue}>
            {children}
          </AuthContext.Provider>
        </ThemeContext.Provider>
      </QueryClientProvider>
    );
  }
  const view = await renderRouter(
    {
      "(tabs)/_layout": TabsLayout,
      "(tabs)/map": () => <Screen label="MAP" />,
      "(tabs)/chats": () => <Screen label="CHATS" />,
      "(tabs)/friends/_layout": friendsLayout,
      "(tabs)/friends/index": () => <Screen label="FRIENDS" />,
      "(tabs)/friends/profile/[username]/index": () => (
        <Screen label="PROFILE" />
      ),
    },
    { initialUrl, wrapper: Wrapper },
  );
  // Let the unread count query settle (React Query notifies observers on a timer).
  await act(() => jest.runOnlyPendingTimersAsync());
  return { view, auth: authValue, queryClient };
}

function tab(name: string) {
  return screen.getByRole("button", { name });
}

beforeEach(() => {
  jest
    .mocked(getUnreadChatCount)
    .mockResolvedValue(axiosResponse({ count: 0 }));
});

describe("app/(tabs)/_layout", () => {
  it("shows the Map, Chats and Friends tabs with the map selected", async () => {
    const { view } = await renderTabs();

    expect(view).toHavePathname("/map");
    expect(screen.getByText("MAP /map")).toBeOnTheScreen();
    expect(tab("Map")).toBeSelected();
    expect(tab("Chats")).not.toBeSelected();
    expect(tab("Friends")).not.toBeSelected();
  });

  it("uses filled icons for the focused tab and outlines for the others", async () => {
    await renderTabs();

    expect(within(tab("Map")).getByTestId("icon:map")).toBeOnTheScreen();
    expect(
      within(tab("Chats")).getByTestId("icon:chatbox-ellipses-outline"),
    ).toBeOnTheScreen();
    expect(
      within(tab("Friends")).getByTestId("icon:people-outline"),
    ).toBeOnTheScreen();

    await fireEvent.press(tab("Chats"));

    expect(screen.getByText("CHATS /chats")).toBeOnTheScreen();
    expect(
      within(tab("Map")).getByTestId("icon:map-outline"),
    ).toBeOnTheScreen();
    expect(
      within(tab("Chats")).getByTestId("icon:chatbox-ellipses"),
    ).toBeOnTheScreen();

    await fireEvent.press(tab("Friends"));

    expect(screen.getByText("FRIENDS /friends")).toBeOnTheScreen();
    expect(within(tab("Friends")).getByTestId("icon:people")).toBeOnTheScreen();
  });

  it("shows no badge and a plain label without unread messages", async () => {
    await renderTabs();

    expect(tab("Chats")).toBeOnTheScreen();
    expect(within(tab("Chats")).queryByText("0")).not.toBeOnTheScreen();
  });

  it.each([
    { count: 1, label: "Chats, 1 unread message" },
    { count: 7, label: "Chats, 7 unread messages" },
  ])("badges the Chats tab with $count unread", async ({ count, label }) => {
    jest.mocked(getUnreadChatCount).mockResolvedValue(axiosResponse({ count }));

    await renderTabs();

    const chats = screen.getByRole("button", { name: label });
    expect(within(chats).getByText(String(count))).toBeOnTheScreen();
  });

  it("does not navigate anywhere without a pending link", async () => {
    const { view, auth } = await renderTabs({ auth: { pendingLink: null } });

    expect(view).toHavePathname("/map");
    expect(auth.clearPendingLink).not.toHaveBeenCalled();
  });

  it("opens a pending profile link above the friends list and clears it", async () => {
    const { view, auth } = await renderTabs({
      auth: { pendingLink: getProfileHref("anna") as Href },
    });

    expect(view).toHavePathname("/friends/profile/anna");
    expect(screen.getByText("PROFILE /friends/profile/anna")).toBeOnTheScreen();
    expect(auth.clearPendingLink).toHaveBeenCalledTimes(1);

    // withAnchor puts the friends list under the profile.
    await act(async () => router.back());
    expect(view).toHavePathname("/friends");
  });
});
