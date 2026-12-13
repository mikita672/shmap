import { useColorScheme } from "@/hooks/use-color-scheme";
import { renderHookWithProviders } from "@/test/utils";

describe("useColorScheme (native)", () => {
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
