import { MaterialIcons } from "@expo/vector-icons";

import {
  PLACE_CATEGORIES,
  PLACE_CATEGORY_INFO,
  countInterests,
  formatPickedCount,
} from "@/lib/place-categories";
import { PlaceCategory, type RouteInterestResponse } from "@/lib/types/api";
import { makeUser } from "@/test/fixtures";

function interest(...categories: PlaceCategory[]): RouteInterestResponse {
  return { user: makeUser(), categories };
}

describe("PLACE_CATEGORIES", () => {
  it("lists every category once, in the API order", () => {
    expect(PLACE_CATEGORIES).toEqual([
      "MUSEUMS",
      "LANDMARKS",
      "VIEWPOINTS",
      "PARKS",
      "FOOD",
      "CAFES",
      "NIGHTLIFE",
      "CULTURE",
      "FAMILY",
      "SHOPPING",
      "CHURCHES",
    ]);
  });

  it("has a label and an existing Material icon for each category", () => {
    for (const category of PLACE_CATEGORIES) {
      const info = PLACE_CATEGORY_INFO[category];
      expect(info.label).not.toBe("");
      expect(MaterialIcons.glyphMap).toHaveProperty(info.icon);
    }
    expect(PLACE_CATEGORY_INFO.CAFES).toEqual({
      label: "Cafés",
      icon: "local-cafe",
    });
  });
});

describe("countInterests", () => {
  it("returns an empty list when nobody picked anything", () => {
    expect(countInterests([])).toEqual([]);
    expect(countInterests([interest(), interest()])).toEqual([]);
  });

  it("counts each category over all members, most picked first", () => {
    expect(
      countInterests([
        interest("FOOD", "PARKS"),
        interest("PARKS", "CAFES"),
        interest("PARKS", "FOOD"),
      ]),
    ).toEqual([
      { category: "PARKS", count: 3 },
      { category: "FOOD", count: 2 },
      { category: "CAFES", count: 1 },
    ]);
  });

  it("keeps the category order for equal counts", () => {
    expect(countInterests([interest("CHURCHES", "MUSEUMS", "FOOD")])).toEqual([
      { category: "MUSEUMS", count: 1 },
      { category: "FOOD", count: 1 },
      { category: "CHURCHES", count: 1 },
    ]);
  });
});

describe("formatPickedCount", () => {
  it.each([
    [0, undefined, "Nobody picked yet"],
    [0, 4, "Nobody picked yet"],
    [3, undefined, "3 picked"],
    [1, 1, "1 of 1 person picked"],
    [2, 4, "2 of 4 people picked"],
  ])("formats %i picked of %s members as %j", (picked, members, expected) => {
    expect(formatPickedCount(picked, members)).toBe(expected);
  });
});
