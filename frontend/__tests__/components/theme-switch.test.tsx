import { Platform } from "react-native";
import { fireEvent, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";

import { ThemeSwitch } from "@/components/theme-switch";
import { renderWithProviders } from "@/test/utils";

const option = (label: "Light" | "Dark" | "Auto") =>
  screen.getByRole("button", { name: `${label} theme` });

/** The track is the outer view that holds the pill and the row of options. */
const track = () => option("Light").parent!.parent!;

describe("ThemeSwitch", () => {
  it.each([
    ["light", "Light"],
    ["dark", "Dark"],
    ["auto", "Auto"],
  ] as const)(
    "marks the %s preference as selected",
    async (preference, label) => {
      await renderWithProviders(<ThemeSwitch />, {
        theme: { themePreference: preference },
      });

      for (const name of ["Light", "Dark", "Auto"] as const) {
        if (name === label) expect(option(name)).toBeSelected();
        else expect(option(name)).not.toBeSelected();
      }
      expect(screen.getByText(label)).toBeOnTheScreen();
    },
  );

  it("switches to another theme with a light haptic tap", async () => {
    const { theme } = await renderWithProviders(<ThemeSwitch />, {
      theme: { themePreference: "auto" },
    });

    await fireEvent.press(option("Dark"));

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(theme.setThemePreference).toHaveBeenCalledWith("dark");
  });

  it("does nothing when the selected theme is tapped again", async () => {
    const { theme } = await renderWithProviders(<ThemeSwitch />, {
      theme: { themePreference: "light" },
    });

    await fireEvent.press(option("Light"));

    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(theme.setThemePreference).not.toHaveBeenCalled();
  });

  it("still switches the theme when the haptic feedback fails", async () => {
    jest
      .mocked(Haptics.impactAsync)
      .mockRejectedValueOnce(new Error("no haptics"));
    const { theme } = await renderWithProviders(<ThemeSwitch />, {
      theme: { themePreference: "light" },
    });

    await fireEvent.press(option("Auto"));

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(theme.setThemePreference).toHaveBeenCalledWith("auto");
  });

  it("skips haptics on web", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const { theme } = await renderWithProviders(<ThemeSwitch />, {
      theme: { themePreference: "light" },
    });

    await fireEvent.press(option("Dark"));

    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(theme.setThemePreference).toHaveBeenCalledWith("dark");
  });

  it("draws the sliding pill only after the track has been measured", async () => {
    await renderWithProviders(<ThemeSwitch />, {
      theme: { themePreference: "dark" },
    });
    expect(track().children).toHaveLength(1);

    await fireEvent.layout(track(), { width: 0, height: 60 });
    expect(track().children).toHaveLength(1);

    await fireEvent.layout(track(), { width: 316, height: 60 });
    expect(track().children).toHaveLength(2);
    // (316 - 2 * 4 padding - 2 * 4 gap) / 3 options
    const pill = track().children[0];
    expect(pill).toHaveStyle({ width: 100 });

    await fireEvent.layout(track(), { width: 316, height: 60 });
    expect(track().children).toHaveLength(2);
  });
});
