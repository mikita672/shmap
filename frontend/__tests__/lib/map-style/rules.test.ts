import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import liberty from "@/lib/map-style/liberty.json";
import { DARK_PALETTE, LIGHT_PALETTE } from "@/lib/map-style/palette";
import { PAINT_RULES } from "@/lib/map-style/rules";

const LIBERTY_LAYER_IDS = (liberty as StyleSpecification).layers.map(
  (layer) => layer.id,
);

function rulesFor(layerId: string) {
  return PAINT_RULES.filter((rule) => rule.match.test(layerId));
}

function paintFor(layerId: string, palette = LIGHT_PALETTE) {
  return rulesFor(layerId).reduce<Record<string, unknown>>(
    (merged, rule) => ({ ...merged, ...rule.paint(palette) }),
    {},
  );
}

describe("PAINT_RULES", () => {
  it.each([
    ["background", { "background-color": LIGHT_PALETTE.land }],
    ["landuse_residential", { "fill-color": LIGHT_PALETTE.residential }],
    [
      "park",
      {
        "fill-color": LIGHT_PALETTE.park,
        "fill-opacity": 1,
        "fill-outline-color": LIGHT_PALETTE.parkOutline,
      },
    ],
    [
      "landcover_wood",
      { "fill-color": LIGHT_PALETTE.wood, "fill-opacity": 0.7 },
    ],
    [
      "landcover_grass",
      { "fill-color": LIGHT_PALETTE.grass, "fill-opacity": 0.7 },
    ],
    ["landcover_ice", { "fill-color": LIGHT_PALETTE.ice }],
    ["landcover_sand", { "fill-color": LIGHT_PALETTE.sand }],
    ["landuse_pitch", { "fill-color": LIGHT_PALETTE.pitch }],
    ["landuse_track", { "fill-color": LIGHT_PALETTE.pitch }],
    ["landuse_cemetery", { "fill-color": LIGHT_PALETTE.cemetery }],
    ["landuse_hospital", { "fill-color": LIGHT_PALETTE.hospital }],
    ["landuse_school", { "fill-color": LIGHT_PALETTE.school }],
    ["water", { "fill-color": LIGHT_PALETTE.water }],
    ["waterway_river", { "line-color": LIGHT_PALETTE.water }],
    ["waterway_tunnel", { "line-color": LIGHT_PALETTE.water }],
    ["aeroway_fill", { "fill-color": LIGHT_PALETTE.aeroway }],
    ["aeroway_runway", { "line-color": LIGHT_PALETTE.runway }],
    ["aeroway_taxiway", { "line-color": LIGHT_PALETTE.runway }],
    [
      "building",
      {
        "fill-color": LIGHT_PALETTE.building,
        "fill-outline-color": LIGHT_PALETTE.buildingOutline,
      },
    ],
    [
      "building-3d",
      {
        "fill-extrusion-color": LIGHT_PALETTE.building3d,
        "fill-extrusion-opacity": 1,
        "fill-extrusion-vertical-gradient": false,
      },
    ],
    ["boundary_3", { "line-color": LIGHT_PALETTE.boundary }],
    ["boundary_2", { "line-color": LIGHT_PALETTE.boundaryCountry }],
    ["boundary_disputed", { "line-color": LIGHT_PALETTE.boundaryCountry }],
    ["road_motorway_casing", { "line-color": LIGHT_PALETTE.motorwayCasing }],
    [
      "bridge_motorway_link_casing",
      { "line-color": LIGHT_PALETTE.motorwayCasing },
    ],
    ["tunnel_motorway", { "line-color": LIGHT_PALETTE.motorway }],
    ["road_motorway_link", { "line-color": LIGHT_PALETTE.motorway }],
    [
      "road_trunk_primary_casing",
      { "line-color": LIGHT_PALETTE.majorRoadCasing },
    ],
    ["tunnel_link_casing", { "line-color": LIGHT_PALETTE.majorRoadCasing }],
    ["bridge_secondary_tertiary", { "line-color": LIGHT_PALETTE.majorRoad }],
    ["road_link", { "line-color": LIGHT_PALETTE.majorRoad }],
    ["road_minor_casing", { "line-color": LIGHT_PALETTE.minorRoadCasing }],
    ["bridge_street_casing", { "line-color": LIGHT_PALETTE.minorRoadCasing }],
    ["tunnel_service_track", { "line-color": LIGHT_PALETTE.minorRoad }],
    ["bridge_street", { "line-color": LIGHT_PALETTE.minorRoad }],
    [
      "bridge_path_pedestrian_casing",
      { "line-color": LIGHT_PALETTE.pathCasing },
    ],
    ["road_path_pedestrian", { "line-color": LIGHT_PALETTE.path }],
    ["road_major_rail", { "line-color": LIGHT_PALETTE.rail }],
    ["tunnel_transit_rail_hatching", { "line-color": LIGHT_PALETTE.rail }],
    [
      "water_name_point_label",
      {
        "text-color": LIGHT_PALETTE.waterLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "waterway_line_label",
      {
        "text-color": LIGHT_PALETTE.waterLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "poi_r20",
      {
        "text-color": LIGHT_PALETTE.poiLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "airport",
      {
        "text-color": LIGHT_PALETTE.poiLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "poi_transit",
      {
        "text-color": LIGHT_PALETTE.transitLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "highway-name-path",
      {
        "text-color": LIGHT_PALETTE.pathLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "highway-name-major",
      {
        "text-color": LIGHT_PALETTE.roadLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "label_city_capital",
      {
        "text-color": LIGHT_PALETTE.placeLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "label_country_1",
      {
        "text-color": LIGHT_PALETTE.placeLabel,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "label_state",
      {
        "text-color": LIGHT_PALETTE.placeLabelMinor,
        "text-halo-color": LIGHT_PALETTE.labelHalo,
      },
    ],
    [
      "natural_earth",
      {
        "raster-brightness-max": LIGHT_PALETTE.reliefBrightness,
        "raster-saturation": LIGHT_PALETTE.reliefSaturation,
      },
    ],
    ["road_area_pattern", { "fill-opacity": LIGHT_PALETTE.patternOpacity }],
    [
      "landcover_wetland",
      { "fill-opacity": 0.8 * LIGHT_PALETTE.patternOpacity },
    ],
  ])("paints %s from the palette", (layerId, paint) => {
    expect(paintFor(layerId)).toEqual(paint);
  });

  it("dims patterns and relief in the dark palette", () => {
    expect(paintFor("landcover_wetland", DARK_PALETTE)).toEqual({
      "fill-opacity": 0.8 * DARK_PALETTE.patternOpacity,
    });
    expect(paintFor("natural_earth", DARK_PALETTE)).toEqual({
      "raster-brightness-max": 0.45,
      "raster-saturation": -0.6,
    });
  });

  it.each([
    "park_outline",
    "road_one_way_arrow",
    "highway-shield-non-us",
    "waterway",
    "my_background",
    "background_2",
    "road_motorway_casing_extra",
  ])("leaves %s alone", (layerId) => {
    expect(rulesFor(layerId)).toEqual([]);
  });

  it("matches each layer of the bundled Liberty style with at most one rule", () => {
    const doubled = LIBERTY_LAYER_IDS.filter((id) => rulesFor(id).length > 1);
    expect(doubled).toEqual([]);
  });

  it("has no rule that misses every layer of the bundled Liberty style", () => {
    const unused = PAINT_RULES.filter(
      (rule) => !LIBERTY_LAYER_IDS.some((id) => rule.match.test(id)),
    ).map((rule) => String(rule.match));
    expect(unused).toEqual([]);
  });
});
