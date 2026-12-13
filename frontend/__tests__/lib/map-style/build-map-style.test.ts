import type {
  LayerSpecification,
  StyleSpecification,
} from "@maplibre/maplibre-react-native";

import { buildMapStyle } from "@/lib/map-style/build-map-style";
import { DARK_PALETTE, LIGHT_PALETTE } from "@/lib/map-style/palette";

function baseStyle(layers: LayerSpecification[]): StyleSpecification {
  return {
    version: 8,
    name: "Test",
    glyphs: "https://tiles.test/fonts/{fontstack}/{range}.pbf",
    sources: {
      openmaptiles: { type: "vector", url: "https://tiles.test/planet" },
    },
    layers,
  };
}

const background: LayerSpecification = {
  id: "background",
  type: "background",
  paint: { "background-color": "#f8f4f0" },
};
const parkOutline: LayerSpecification = {
  id: "park_outline",
  type: "line",
  source: "openmaptiles",
  "source-layer": "park",
  paint: { "line-color": "#00ff00" },
};
const building: LayerSpecification = {
  id: "building",
  type: "fill",
  source: "openmaptiles",
  "source-layer": "building",
  paint: {
    "fill-color": "#ff0000",
    "fill-outline-color": "#ff0000",
    "fill-antialias": true,
  },
};
const oneWayArrow: LayerSpecification = {
  id: "road_one_way_arrow",
  type: "symbol",
  source: "openmaptiles",
  "source-layer": "transportation",
  layout: { "icon-image": "arrow" },
};
const cityLabel: LayerSpecification = {
  id: "label_city",
  type: "symbol",
  source: "openmaptiles",
  "source-layer": "place",
  paint: {
    "text-color": "#333",
    "text-halo-color": "#fff",
    "text-halo-width": 1.2,
  },
};

describe("buildMapStyle", () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("recolors the layers with the palette and keeps their other paint properties", () => {
    const style = buildMapStyle(
      baseStyle([background, building, cityLabel]),
      LIGHT_PALETTE,
    );

    expect(style.layers).toEqual([
      { ...background, paint: { "background-color": LIGHT_PALETTE.land } },
      {
        ...building,
        paint: {
          "fill-color": LIGHT_PALETTE.building,
          "fill-outline-color": LIGHT_PALETTE.buildingOutline,
          "fill-antialias": true,
        },
      },
      {
        ...cityLabel,
        paint: {
          "text-color": LIGHT_PALETTE.placeLabel,
          "text-halo-color": LIGHT_PALETTE.labelHalo,
          "text-halo-width": 1.2,
        },
      },
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("uses the dark palette's colors and light for the dark style", () => {
    const style = buildMapStyle(
      baseStyle([background, building]),
      DARK_PALETTE,
    );

    expect(style.light).toEqual(DARK_PALETTE.light);
    expect(style.layers[0]).toMatchObject({
      paint: { "background-color": DARK_PALETTE.land },
    });
    expect(style.layers[1]).toMatchObject({
      paint: { "fill-color": DARK_PALETTE.building },
    });
  });

  it("removes the park outline layer", () => {
    const style = buildMapStyle(
      baseStyle([background, parkOutline, building]),
      LIGHT_PALETTE,
    );

    expect(style.layers.map((layer) => layer.id)).toEqual([
      "background",
      "building",
    ]);
  });

  it("keeps a layer without a matching rule as it is", () => {
    const style = buildMapStyle(baseStyle([oneWayArrow]), LIGHT_PALETTE);

    expect(style.layers[0]).toBe(oneWayArrow);
    expect(warn).not.toHaveBeenCalled();
  });

  it("adds paint to a matching layer that had none", () => {
    const water: LayerSpecification = {
      id: "water",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "water",
    };
    const style = buildMapStyle(baseStyle([water]), LIGHT_PALETTE);

    expect(style.layers[0]).toEqual({
      ...water,
      paint: { "fill-color": LIGHT_PALETTE.water },
    });
  });

  it("keeps the rest of the base style, sets the palette's light and leaves the base alone", () => {
    const base = baseStyle([background]);
    const copy = structuredClone(base);

    const style = buildMapStyle(base, LIGHT_PALETTE);

    expect(style).toMatchObject({
      version: 8,
      name: "Test",
      glyphs: base.glyphs,
      sources: base.sources,
      light: LIGHT_PALETTE.light,
    });
    expect(base).toEqual(copy);
  });

  it("warns in development about colors no rule covers", () => {
    const unthemed: LayerSpecification = {
      id: "custom_line",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      paint: { "line-color": "#123456", "line-width": 2 },
    };

    const style = buildMapStyle(baseStyle([unthemed, building]), LIGHT_PALETTE);

    expect(style.layers[0]).toBe(unthemed);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "Map style rules:\ncustom_line: line-color keeps its Liberty color",
    );
  });

  it("warns in development when a rule sets properties the layer type cannot use", () => {
    const lineWater: LayerSpecification = {
      id: "water",
      type: "line",
      source: "openmaptiles",
      "source-layer": "water",
      paint: { "line-color": "#0000ff" },
    };
    const symbolBuilding: LayerSpecification = {
      id: "building",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "building",
    };

    buildMapStyle(baseStyle([lineWater, symbolBuilding]), LIGHT_PALETTE);

    expect(warn).toHaveBeenCalledWith(
      [
        "Map style rules:",
        "water: line-color keeps its Liberty color",
        "water: line layer can't use fill-color",
        "building: symbol layer can't use fill-color",
        "building: symbol layer can't use fill-outline-color",
      ].join("\n"),
    );
  });

  it("accepts text and icon properties on symbol layers", () => {
    buildMapStyle(baseStyle([cityLabel]), DARK_PALETTE);

    expect(warn).not.toHaveBeenCalled();
  });

  it("does not check the rules in production builds", () => {
    jest.replaceProperty(
      globalThis as typeof globalThis & { __DEV__: boolean },
      "__DEV__",
      false,
    );
    const unthemed: LayerSpecification = {
      id: "custom_line",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      paint: { "line-color": "#123456" },
    };

    const style = buildMapStyle(
      baseStyle([unthemed, background]),
      LIGHT_PALETTE,
    );

    expect(warn).not.toHaveBeenCalled();
    expect(style.layers[1]).toMatchObject({
      paint: { "background-color": LIGHT_PALETTE.land },
    });
  });
});
