import { useTabColors, type TabBarTone } from "@/hooks/useTabColors";
import { renderHookWithProviders } from "@/test/utils";

const RUSSET = "hsl(22.74, 65.52%, 28.43%)";
const DARK_RUSSET = "hsl(22.74, 65.52%, 18%)";
const LEMON_MERINGUE = "hsl(43, 81%, 88%)";
const DARKER_OLIVE = "hsl(93, 15%, 22%)";
const CAMEL = "hsl(30, 34%, 58%)";
const LIGHT_CAMEL = "hsl(30, 34%, 75%)";

describe("useTabColors", () => {
  it("uses the default light palette when no tone is given", async () => {
    const { result } = await renderHookWithProviders(() => useTabColors(), {
      isDark: false,
    });

    expect(result.current).toEqual({
      background: "hsl(74, 22%, 62%)",
      border: "hsl(74, 22%, 45%)",
      icon: DARKER_OLIVE,
      iconActive: RUSSET,
      bubble: LEMON_MERINGUE,
      label: DARKER_OLIVE,
      labelActive: DARK_RUSSET,
    });
  });

  it("uses the default dark palette in dark mode", async () => {
    const { result } = await renderHookWithProviders(
      () => useTabColors("default"),
      {
        isDark: true,
      },
    );

    expect(result.current).toEqual({
      background: "hsl(93, 15%, 18%)",
      border: "hsl(93, 15%, 50%)",
      icon: "hsl(52, 93%, 93%)",
      iconActive: RUSSET,
      bubble: CAMEL,
      label: "hsl(52, 93%, 93%)",
      labelActive: CAMEL,
    });
  });

  it("uses the contrast light palette (Dark Olive Green bar) for the contrast tone", async () => {
    const { result } = await renderHookWithProviders(
      () => useTabColors("contrast"),
      {
        isDark: false,
      },
    );

    expect(result.current).toEqual({
      background: "hsl(93.1, 15.03%, 37.84%)",
      border: "hsl(93.1, 15.03%, 37.84%)",
      icon: LEMON_MERINGUE,
      iconActive: RUSSET,
      bubble: LEMON_MERINGUE,
      label: LEMON_MERINGUE,
      labelActive: LEMON_MERINGUE,
    });
  });

  it("uses the contrast dark palette (Russet bar) for the contrast tone in dark mode", async () => {
    const { result } = await renderHookWithProviders(
      () => useTabColors("contrast"),
      {
        isDark: true,
      },
    );

    expect(result.current).toEqual({
      background: RUSSET,
      border: RUSSET,
      icon: LIGHT_CAMEL,
      iconActive: RUSSET,
      bubble: CAMEL,
      label: LIGHT_CAMEL,
      labelActive: LIGHT_CAMEL,
    });
  });

  it.each<[TabBarTone, boolean]>([
    ["default", false],
    ["default", true],
    ["contrast", false],
    ["contrast", true],
  ])(
    "draws the contrast bar's border in the bar color only (%s, dark %s)",
    async (tone, isDark) => {
      const { result } = await renderHookWithProviders(
        () => useTabColors(tone),
        { isDark },
      );

      expect(result.current.border === result.current.background).toBe(
        tone === "contrast",
      );
    },
  );
});
