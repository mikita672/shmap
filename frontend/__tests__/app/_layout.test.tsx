import React from "react";
import { Pressable, Text } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { act, fireEvent } from "@testing-library/react-native";
import { router, Slot, usePathname, useTheme } from "expo-router";
import { colorScheme } from "nativewind";
import * as sonner from "sonner-native";

import { renderRouter, screen } from "@/test/router";
import { secureStoreValues } from "@/test/mocks/expo-secure-store";
import { axiosResponse } from "@/test/fixtures";
import RootLayout from "@/app/_layout";
import Index from "@/app/index";
import AuthLayout from "@/app/(auth)/_layout";
import { useAuth } from "@/hooks/useAuth";
import { logoutUser } from "@/lib/api/auth";
import { getMapSupport } from "@/lib/map-apps";

jest.mock("@/lib/api/auth");
jest.mock("@/lib/map-apps");

function Probe({ label }: { label: string }) {
  const pathname = usePathname();
  const { dark } = useTheme();
  return <Text>{`${label} ${pathname} ${dark ? "dark" : "light"}`}</Text>;
}

function LoginProbe() {
  const { signIn } = useAuth();
  return (
    <>
      <Probe label="LOGIN" />
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          signIn({ access_token: "new-access", refresh_token: "new-refresh" })
        }
      >
        <Text>Sign in</Text>
      </Pressable>
    </>
  );
}

function MapProbe() {
  const { signOut } = useAuth();
  return (
    <>
      <Probe label="MAP" />
      <Pressable accessibilityRole="button" onPress={() => signOut()}>
        <Text>Sign out</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => signOut({ redirectTo: "/passwordReset" })}
      >
        <Text>Sign out and reset</Text>
      </Pressable>
    </>
  );
}

const PROTECTED_STUBS = [
  "profile",
  "settings",
  "blocked-users",
  "map-data",
  "edit-profile",
  "change-password",
  "user/[username]/index",
  "user/[username]/friends",
  "user/[username]/mutual-friends",
  "user/[username]/routes",
  "chat/[chatId]/index",
  "chat/[chatId]/info",
  "chat/[chatId]/add-members",
  "chat/[chatId]/pick-place",
  "chat/[chatId]/place",
  "chat/[chatId]/routes",
  "new-group/index",
  "new-group/details",
  "add-to-group/[userId]",
  "send-place",
  "route/[routeId]/index",
  "route/[routeId]/add-stop",
  "route/[routeId]/done",
  "scan",
];

function appRoutes() {
  const stubs = Object.fromEntries(
    PROTECTED_STUBS.map((name) => [
      name,
      () => <Probe label={name.toUpperCase()} />,
    ]),
  );
  return {
    _layout: RootLayout,
    index: Index,
    "(auth)/_layout": AuthLayout,
    "(auth)/login": LoginProbe,
    "(auth)/register": () => <Probe label="REGISTER" />,
    "(auth)/passwordReset": () => <Probe label="RESET" />,
    "(tabs)/_layout": () => <Slot />,
    "(tabs)/map": MapProbe,
    "u/[username]": () => <Probe label="CARD" />,
    ...stubs,
  };
}

async function renderApp(initialUrl = "/") {
  const view = await renderRouter(appRoutes(), { initialUrl });
  // The stored token is read asynchronously by AuthProvider.
  await act(async () => {});
  return view;
}

beforeEach(() => {
  // No push token without permission, so usePushRegistration stays idle (it needs an
  // EAS project ID that Jest's expo-constants does not provide).
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    status: Notifications.PermissionStatus.DENIED,
    granted: false,
    canAskAgain: false,
    expires: "never",
  });
  jest.mocked(logoutUser).mockResolvedValue(axiosResponse({}));
  jest.mocked(getMapSupport).mockResolvedValue({
    routeApps: ["google"],
    canOpenStop: true,
  });
});

describe("app/_layout module setup", () => {
  function importLayoutInIsolation() {
    let mocks: {
      onLog: jest.Mock;
      setNotificationHandler: jest.Mock;
    } = { onLog: jest.fn(), setNotificationHandler: jest.fn() };
    jest.isolateModules(() => {
      mocks = {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        onLog: require("@maplibre/maplibre-react-native").LogManager.onLog,
        setNotificationHandler:
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-notifications").setNotificationHandler,
      };
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("@/app/_layout");
    });
    return mocks;
  }

  it("registers a MapLibre log filter and the notification handler on import", () => {
    const { onLog, setNotificationHandler } = importLayoutInIsolation();

    expect(onLog).toHaveBeenCalledTimes(1);
    expect(setNotificationHandler).toHaveBeenCalledTimes(1);
    expect(setNotificationHandler).toHaveBeenCalledWith({
      handleNotification: expect.any(Function),
    });
  });

  it.each([
    { flag: "1", calls: 1 },
    { flag: undefined, calls: 0 },
  ])(
    "hides LogBox notifications only in e2e runs (EXPO_PUBLIC_E2E=$flag)",
    ({ flag, calls }) => {
      jest.replaceProperty(process, "env", {
        ...process.env,
        EXPO_PUBLIC_E2E: flag,
      });
      let ignoreAllLogs: jest.SpyInstance | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { LogBox } = require("react-native");
        ignoreAllLogs = jest
          .spyOn(LogBox, "ignoreAllLogs")
          .mockImplementation(() => {});
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("@/app/_layout");
      });

      expect(ignoreAllLogs).toHaveBeenCalledTimes(calls);
    },
  );

  it.each([
    {
      tag: "Mbgl-LocationComponent",
      message: "Failed to obtain last location update: no provider",
      swallowed: true,
    },
    {
      tag: "Mbgl-LocationComponent",
      message: "Location permission denied",
      swallowed: false,
    },
    {
      tag: "Mbgl-HttpRequest",
      message: "Failed to obtain last location update",
      swallowed: false,
    },
  ])(
    "log filter swallows=$swallowed for $tag: $message",
    ({ tag, message, swallowed }) => {
      const { onLog } = importLayoutInIsolation();
      const filter = onLog.mock.calls[0][0] as (log: {
        tag: string;
        message: string;
      }) => boolean;

      expect(filter({ tag, message })).toBe(swallowed);
    },
  );
});

describe("RootLayout navigation", () => {
  it("renders nothing until the stored session has been read", async () => {
    let resolveToken: (token: string | null) => void = () => {};
    jest.mocked(SecureStore.getItemAsync).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );

    await renderRouter(appRoutes(), { initialUrl: "/" });
    await act(async () => {});

    expect(screen.queryByText(/LOGIN|MAP/)).not.toBeOnTheScreen();

    await act(async () => resolveToken(null));

    expect(await screen.findByText("LOGIN /login light")).toBeOnTheScreen();
  });

  it("sends a signed-out user from the index to the login screen", async () => {
    const view = await renderApp("/");

    expect(view).toHavePathname("/login");
    expect(screen.getByText("LOGIN /login light")).toBeOnTheScreen();
  });

  it("sends a signed-in user from the index to the map tab", async () => {
    secureStoreValues.set("access_token", "stored-token");

    const view = await renderApp("/");

    expect(view).toHavePathname("/map");
    expect(screen.getByText("MAP /map light")).toBeOnTheScreen();
  });

  it("keeps protected screens away from a signed-out user", async () => {
    const view = await renderApp("/settings");

    expect(view).toHavePathname("/login");
    expect(screen.queryByText(/^SETTINGS/)).not.toBeOnTheScreen();
  });

  it("keeps auth screens away from a signed-in user", async () => {
    secureStoreValues.set("access_token", "stored-token");

    const view = await renderApp("/register");

    expect(view).toHavePathname("/map");
    expect(screen.queryByText(/^REGISTER/)).not.toBeOnTheScreen();
  });

  it("opens protected screens for a signed-in user", async () => {
    secureStoreValues.set("access_token", "stored-token");

    const view = await renderApp("/settings");

    expect(view).toHavePathname("/settings");
    expect(screen.getByText("SETTINGS /settings light")).toBeOnTheScreen();
  });

  it.each([
    { signedIn: false, state: "signed out" },
    { signedIn: true, state: "signed in" },
  ])("opens a public profile card link when $state", async ({ signedIn }) => {
    if (signedIn) secureStoreValues.set("access_token", "stored-token");

    const view = await renderApp("/u/anna");

    expect(view).toHavePathname("/u/anna");
    expect(screen.getByText("CARD /u/anna light")).toBeOnTheScreen();
  });

  it("moves to the map once the user signs in", async () => {
    const view = await renderApp("/login");

    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    await act(async () => {});

    expect(view).toHavePathname("/map");
    expect(secureStoreValues.get("access_token")).toBe("new-access");
  });

  it("moves back to the login screen once the user signs out", async () => {
    secureStoreValues.set("access_token", "stored-token");
    const view = await renderApp("/");

    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await act(async () => {});

    expect(logoutUser).toHaveBeenCalledTimes(1);
    expect(view).toHavePathname("/login");
    expect(secureStoreValues.has("access_token")).toBe(false);
  });

  it("follows the redirect requested at sign-out to an auth screen", async () => {
    secureStoreValues.set("access_token", "stored-token");
    const view = await renderApp("/");

    await fireEvent.press(
      screen.getByRole("button", { name: "Sign out and reset" }),
    );
    await act(async () => {});

    expect(view).toHavePathname("/passwordReset");
    expect(screen.getByText("RESET /passwordReset light")).toBeOnTheScreen();

    // The redirect is consumed: going back lands on the login screen, not the reset again.
    await act(async () => router.back());
    expect(view).toHavePathname("/login");
  });

  it("uses the dark navigation theme when the device is in dark mode", async () => {
    // The theme preference defaults to "auto", which follows the system color scheme.
    colorScheme.set("dark");
    try {
      await renderApp("/");

      expect(screen.getByText("LOGIN /login dark")).toBeOnTheScreen();
    } finally {
      await act(async () => colorScheme.set("system"));
    }
  });
});

describe("RootLayout map apps", () => {
  it("looks for map apps again once signing out clears the cache", async () => {
    secureStoreValues.set("access_token", "stored-token");
    await renderApp("/");
    jest.mocked(getMapSupport).mockClear();

    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await act(async () => {});

    expect(getMapSupport).toHaveBeenCalledTimes(1);
  });
});

describe("RootLayout toaster", () => {
  it("shows toasts below the header and keeps them in the accessibility tree", async () => {
    const toaster = jest.spyOn(sonner, "Toaster");

    await renderApp("/");

    expect(toaster.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        position: "top-center",
        offset: 112,
        positionerStyle: { bottom: 0 },
      }),
    );
  });
});
