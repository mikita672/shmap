import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { TitleHeader } from "@/components/ui/title-header";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

describe("TitleHeader", () => {
  it("shows the title as a heading next to a 40 px back arrow", async () => {
    await renderWithProviders(<TitleHeader title="Blocked users" />);

    expect(
      screen.getByRole("heading", { name: "Blocked users" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("keyboard-arrow-left"))).toHaveStyle({
      fontSize: 40,
    });
  });

  it("navigates back by default", async () => {
    await renderWithProviders(<TitleHeader title="Blocked users" />);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("calls onBack instead when given", async () => {
    const onBack = jest.fn();
    await renderWithProviders(
      <TitleHeader title="Edit profile" onBack={onBack} />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Go back" }));

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    [0, 48],
    [60, 68],
  ])(
    "with a %i px top inset sits %i px from the top",
    async (top, marginTop) => {
      await renderWithProviders(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 640 },
            insets: { top, bottom: 0, left: 0, right: 0 },
          }}
        >
          <TitleHeader title="Privacy" />
        </SafeAreaProvider>,
      );

      expect(
        screen.getByRole("heading", { name: "Privacy" }).parent,
      ).toHaveStyle({ marginTop });
    },
  );
});
