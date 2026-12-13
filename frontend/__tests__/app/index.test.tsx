import React from "react";
import { screen } from "@testing-library/react-native";

import { renderWithProviders } from "@/test/utils";
import Index from "@/app/index";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

describe("app/index", () => {
  it("renders nothing while the session is loading", async () => {
    await renderWithProviders(<Index />, {
      auth: { isLoading: true, isAuthenticated: false },
    });

    expect(screen.queryByTestId("redirect")).not.toBeOnTheScreen();
    expect(screen.toJSON()).toBeNull();
  });

  it.each([
    { isAuthenticated: true, href: "/(tabs)/map" },
    { isAuthenticated: false, href: "/(auth)/login" },
  ])(
    "redirects to $href when isAuthenticated=$isAuthenticated",
    async ({ isAuthenticated, href }) => {
      await renderWithProviders(<Index />, {
        auth: { isLoading: false, isAuthenticated },
      });

      expect(screen.getByTestId("redirect")).toHaveProp("href", href);
    },
  );
});
