import { useColorScheme } from "@/hooks/use-color-scheme";
import { renderHookWithProviders } from "@/test/utils";

// Runs in the web project, where "@/hooks/use-color-scheme" resolves to the .web.ts file.
describe("useColorScheme (web)", () => {
  it.each([
    [false, "light"],
    [true, "dark"],
  ] as const)(
    "returns the app theme's color scheme (isDark %s → %s)",
    async (isDark, expected) => {
      const { result } = await renderHookWithProviders(() => useColorScheme(), {
        isDark,
      });

      expect(result.current).toBe(expected);
    },
  );
});
