import { renderHook } from "@testing-library/react-native";

import { useTheme } from "@/hooks/useTheme";
import { renderHookWithProviders } from "@/test/utils";

describe("useTheme", () => {
  it("returns the value of the surrounding ThemeProvider", async () => {
    const { result, theme } = await renderHookWithProviders(() => useTheme(), {
      theme: { themePreference: "dark", isDark: true },
    });

    expect(result.current).toBe(theme);
    expect(result.current.themePreference).toBe("dark");
    expect(result.current.colorScheme).toBe("dark");
  });

  it("throws a clear error when used outside a ThemeProvider", async () => {
    // React logs the render error before rethrowing it.
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(renderHook(() => useTheme())).rejects.toThrow(
      "useTheme must be used within a ThemeProvider",
    );
    consoleError.mockRestore();
  });
});
