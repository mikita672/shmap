import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ui/screen-header";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

function withTopInset(top: number, ui: React.ReactElement) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 320, height: 640 },
        insets: { top, bottom: 0, left: 0, right: 0 },
      }}
    >
      {ui}
    </SafeAreaProvider>
  );
}

describe("ScreenHeader", () => {
  it("shows the title as a heading", async () => {
    await renderWithProviders(<ScreenHeader title="Settings" />);

    expect(screen.getByRole("heading", { name: "Settings" })).toBeOnTheScreen();
  });

  it("goes back from its back button", async () => {
    await renderWithProviders(<ScreenHeader title="Settings" />);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, 48],
    [24, 48],
    [40, 48],
    [52, 60],
  ])(
    "with a %i px top inset sits %i px from the top",
    async (top, marginTop) => {
      await renderWithProviders(
        withTopInset(top, <ScreenHeader title="Settings" />),
      );

      expect(
        screen.getByRole("heading", { name: "Settings" }).parent,
      ).toHaveStyle({ marginTop });
    },
  );
});
