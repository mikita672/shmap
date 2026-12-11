import { screen } from "@testing-library/react-native";

import { HelloWave } from "@/components/hello-wave";
import { renderWithProviders } from "@/test/utils";

describe("HelloWave", () => {
  it("shows a waving hand", async () => {
    await renderWithProviders(<HelloWave />);

    expect(screen.getByText("👋")).toBeOnTheScreen();
  });

  it("uses the large emoji text size", async () => {
    await renderWithProviders(<HelloWave />);

    expect(screen.getByText("👋")).toHaveStyle({
      fontSize: 28,
      lineHeight: 32,
    });
  });
});
