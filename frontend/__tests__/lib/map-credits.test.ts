import { MAP_CREDIT_GROUPS, MAP_DATA_CREDIT } from "@/lib/map-credits";

describe("MAP_CREDIT_GROUPS", () => {
  it("groups the credits by what they are used for", () => {
    expect(MAP_CREDIT_GROUPS.map((group) => group.title)).toEqual([
      "Map",
      "Search and directions",
      "Map engine",
    ]);
  });

  it("credits every service and library the map uses", () => {
    expect(
      MAP_CREDIT_GROUPS.flatMap((group) =>
        group.credits.map((credit) => credit.name),
      ),
    ).toEqual([
      "OpenStreetMap",
      "OpenMapTiles",
      "OpenFreeMap",
      "Natural Earth",
      "OSM Liberty",
      "Photon by komoot",
      "openrouteservice",
      "MapLibre Native",
      "MapLibre React Native",
    ]);
  });

  it("gives each credit a usage, a license and an https link", () => {
    for (const credit of MAP_CREDIT_GROUPS.flatMap((group) => group.credits)) {
      expect(credit.usage).not.toBe("");
      expect(credit.license).not.toBe("");
      expect(new URL(credit.url).protocol).toBe("https:");
    }
  });

  it("names the OpenStreetMap license", () => {
    expect(MAP_CREDIT_GROUPS[0].credits[0]).toEqual({
      name: "OpenStreetMap",
      usage: "Map data",
      license: "ODbL 1.0",
      url: "https://www.openstreetmap.org/copyright",
    });
  });
});

describe("MAP_DATA_CREDIT", () => {
  it("credits OpenStreetMap and OpenMapTiles on the map", () => {
    expect(MAP_DATA_CREDIT).toBe("© OpenStreetMap  © OpenMapTiles");
  });
});
