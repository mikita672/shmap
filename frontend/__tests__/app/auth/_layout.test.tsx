import React from "react";
import { Text } from "react-native";
import type { Href } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";

import { renderRouter, screen } from "@/test/router";
import {
  createAuthValue,
  createTestQueryClient,
  type AuthContextValue,
} from "@/test/utils";
import AuthLayout from "@/app/(auth)/_layout";
import { AuthContext } from "@/providers/AuthProvider";

function renderAuthStack(
  auth: Partial<AuthContextValue>,
  initialUrl = "/login",
) {
  const value = createAuthValue({ isAuthenticated: false, ...auth });
  const queryClient = createTestQueryClient();
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    );
  }
  return {
    auth: value,
    view: renderRouter(
      {
        "(auth)/_layout": AuthLayout,
        "(auth)/login": () => <Text>LOGIN</Text>,
        "(auth)/register": () => <Text>REGISTER</Text>,
        "(auth)/passwordReset": () => <Text>RESET</Text>,
      },
      { initialUrl, wrapper: Wrapper },
    ),
  };
}

describe("app/(auth)/_layout", () => {
  it.each([
    { url: "/login", text: "LOGIN" },
    { url: "/register", text: "REGISTER" },
    { url: "/passwordReset", text: "RESET" },
  ])("renders the $url screen", async ({ url, text }) => {
    const { view } = renderAuthStack({}, url);

    expect(await view).toHavePathname(url);
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it("stays on the current screen and keeps nothing to clear without a pending redirect", async () => {
    const { view, auth } = renderAuthStack({ pendingRedirect: null });

    expect(await view).toHavePathname("/login");
    expect(auth.clearPendingRedirect).not.toHaveBeenCalled();
  });

  it("opens the pending redirect once and clears it", async () => {
    const { view, auth } = renderAuthStack({
      pendingRedirect: "/passwordReset" as Href,
    });

    const result = await view;

    expect(result).toHavePathname("/passwordReset");
    expect(screen.getByText("RESET")).toBeOnTheScreen();
    expect(auth.clearPendingRedirect).toHaveBeenCalledTimes(1);
  });
});
