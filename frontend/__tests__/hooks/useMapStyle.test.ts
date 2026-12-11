import { useMapStyle } from "@/hooks/useMapStyle";
import { MAP_STYLE_JSON } from "@/lib/map-style";
import { renderHookWithProviders } from "@/test/utils";

describe("useMapStyle", () => {
  it.each([
    { isDark: false, scheme: "light" as const },
    { isDark: true, scheme: "dark" as const },
  ])("returns the $scheme map style JSON", async ({ isDark, scheme }) => {
    const { result } = await renderHookWithProviders(() => useMapStyle(), {
      isDark,
    });

    expect(result.current).toBe(MAP_STYLE_JSON[scheme]);
    expect(JSON.parse(result.current)).toEqual(
      expect.objectContaining({ layers: expect.any(Array) }),
    );
  });

  it("switches style when the theme changes", async () => {
    const light = await renderHookWithProviders(() => useMapStyle(), {
      isDark: false,
    });
    const dark = await renderHookWithProviders(() => useMapStyle(), {
      isDark: true,
    });

    expect(light.result.current).not.toBe(dark.result.current);
  });
});
