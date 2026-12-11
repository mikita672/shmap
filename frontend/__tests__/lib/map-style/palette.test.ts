import {
  DARK_PALETTE,
  LIGHT_PALETTE,
  type MapPalette,
} from "@/lib/map-style/palette";

const NUMBER_KEYS = [
  "reliefBrightness",
  "reliefSaturation",
  "patternOpacity",
] as const;

function colorEntries(palette: MapPalette) {
  return Object.entries(palette).filter(
    ([key]) =>
      key !== "light" && !(NUMBER_KEYS as readonly string[]).includes(key),
  );
}

describe.each([
  ["LIGHT_PALETTE", LIGHT_PALETTE],
  ["DARK_PALETTE", DARK_PALETTE],
])("%s", (_, palette) => {
  it("uses six-digit hex colors", () => {
    for (const [key, value] of colorEntries(palette)) {
      expect([key, value]).toEqual([
        key,
        expect.stringMatching(/^#[0-9A-Fa-f]{6}$/),
      ]);
    }
  });

  it("uses a soft viewport light for the 3D buildings", () => {
    expect(palette.light).toEqual({
      anchor: "viewport",
      color: expect.stringMatching(/^#ffffff$/i),
      intensity: 0.2,
      position: [1.15, 210, 30],
    });
  });

  it("keeps relief and pattern values in the ranges MapLibre accepts", () => {
    expect(palette.reliefBrightness).toBeGreaterThanOrEqual(0);
    expect(palette.reliefBrightness).toBeLessThanOrEqual(1);
    expect(palette.reliefSaturation).toBeGreaterThanOrEqual(-1);
    expect(palette.reliefSaturation).toBeLessThanOrEqual(1);
    expect(palette.patternOpacity).toBeGreaterThanOrEqual(0);
    expect(palette.patternOpacity).toBeLessThanOrEqual(1);
  });
});

describe("palettes", () => {
  it("define the same keys", () => {
    expect(Object.keys(DARK_PALETTE).sort()).toEqual(
      Object.keys(LIGHT_PALETTE).sort(),
    );
  });

  it("give every map color a dark variant", () => {
    const same = colorEntries(LIGHT_PALETTE)
      .filter(([key, value]) => DARK_PALETTE[key as keyof MapPalette] === value)
      .map(([key]) => key);
    expect(same).toEqual([]);
  });

  it("keep the full relief and patterns in light mode and dim them in dark mode", () => {
    expect(LIGHT_PALETTE).toMatchObject({
      reliefBrightness: 1,
      reliefSaturation: 0,
      patternOpacity: 1,
    });
    expect(DARK_PALETTE).toMatchObject({
      reliefBrightness: 0.45,
      reliefSaturation: -0.6,
      patternOpacity: 0.12,
    });
  });
});
