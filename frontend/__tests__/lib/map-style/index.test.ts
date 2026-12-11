import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import { MAP_STYLE_JSON, MAP_STYLES } from "@/lib/map-style";
import liberty from "@/lib/map-style/liberty.json";
import { DARK_PALETTE, LIGHT_PALETTE } from "@/lib/map-style/palette";

const BASE = liberty as StyleSpecification;

function layer(style: StyleSpecification, id: string) {
  return style.layers.find((candidate) => candidate.id === id);
}

describe("MAP_STYLES", () => {
  it.each([
    ["light", MAP_STYLES.light, LIGHT_PALETTE],
    ["dark", MAP_STYLES.dark, DARK_PALETTE],
  ])(
    "builds the %s style from Liberty with its palette",
    (_, style, palette) => {
      expect(style.light).toEqual(palette.light);
      expect(style.sources).toEqual(BASE.sources);
      expect(style.glyphs).toBe(BASE.glyphs);
      expect(layer(style, "background")).toMatchObject({
        paint: { "background-color": palette.land },
      });
      expect(layer(style, "water")).toMatchObject({
        paint: { "fill-color": palette.water },
      });
      expect(layer(style, "label_city")).toMatchObject({
        paint: {
          "text-color": palette.placeLabel,
          "text-halo-color": palette.labelHalo,
        },
      });
      expect(layer(style, "building-3d")).toMatchObject({
        paint: { "fill-extrusion-color": palette.building3d },
      });
    },
  );

  it("drops only the park outline from Liberty and keeps the layer order", () => {
    const expected = BASE.layers
      .map((l) => l.id)
      .filter((id) => id !== "park_outline");

    expect(MAP_STYLES.light.layers.map((l) => l.id)).toEqual(expected);
    expect(MAP_STYLES.dark.layers.map((l) => l.id)).toEqual(expected);
  });

  it("does not change the bundled Liberty style", () => {
    expect(layer(BASE, "park_outline")).toBeDefined();
    expect(BASE).not.toHaveProperty("light");
  });

  it("themes every color of Liberty without development warnings", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh import to watch the build
      require("@/lib/map-style");
    });

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("MAP_STYLE_JSON", () => {
  it("holds the styles serialized for the native map", () => {
    expect(JSON.parse(MAP_STYLE_JSON.light)).toEqual(MAP_STYLES.light);
    expect(JSON.parse(MAP_STYLE_JSON.dark)).toEqual(MAP_STYLES.dark);
    expect(MAP_STYLE_JSON.light).not.toBe(MAP_STYLE_JSON.dark);
  });
});
