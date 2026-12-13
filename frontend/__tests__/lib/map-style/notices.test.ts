import { MAP_STYLE_NOTICES } from "@/lib/map-style/notices";

describe("MAP_STYLE_NOTICES", () => {
  it("lists the licenses of the two style sources", () => {
    expect(MAP_STYLE_NOTICES.map((notice) => notice.title)).toEqual([
      "OSM Liberty map style, derived from OSM Bright (Mapbox Open Styles)",
      "OpenFreeMap styles",
    ]);
  });

  it("keeps the BSD copyright, conditions and disclaimer for OSM Liberty", () => {
    const [liberty] = MAP_STYLE_NOTICES;

    expect(liberty.paragraphs[0]).toBe(
      "Mapbox Open Styles are copyright (c) 2014, Mapbox, all rights reserved.",
    );
    expect(
      liberty.paragraphs.filter((text) => text.startsWith("* ")),
    ).toHaveLength(3);
    expect(liberty.paragraphs.at(-1)).toMatch(
      /^THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT/,
    );
  });

  it("keeps the MIT copyright, permission and disclaimer for OpenFreeMap", () => {
    const [, openFreeMap] = MAP_STYLE_NOTICES;

    expect(openFreeMap.paragraphs.slice(0, 2)).toEqual([
      "MIT License",
      "Copyright (c) 2023 Zsolt Ero",
    ]);
    expect(openFreeMap.paragraphs[2]).toMatch(
      /^Permission is hereby granted, free of charge/,
    );
    expect(openFreeMap.paragraphs.at(-1)).toMatch(
      /^THE SOFTWARE IS PROVIDED "AS IS"/,
    );
  });

  it("has no empty paragraphs", () => {
    for (const notice of MAP_STYLE_NOTICES) {
      expect(notice.paragraphs.length).toBeGreaterThan(0);
      for (const paragraph of notice.paragraphs) {
        expect(paragraph.trim()).not.toBe("");
      }
    }
  });
});
