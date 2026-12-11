import { foldForSearch } from "@/lib/search-text";

describe("foldForSearch", () => {
  it.each([
    ["Anna", "anna"],
    ["", ""],
    // Polish letters: every one but ł decomposes into a base letter + mark.
    ["ąćęłńóśźż", "acelnoszz"],
    ["ĄĆĘŁŃÓŚŹŻ", "acelnoszz"],
    ["Łódź", "lodz"],
    ["Żółć Gęślą", "zolc gesla"],
    ["Kraków", "krakow"],
    // Other diacritics.
    ["Crème brûlée", "creme brulee"],
    ["Ñandú", "nandu"],
    // Letters with no decomposition use the replacement table.
    ["đ ð ø ħ ı ŧ", "d d o h i t"],
    ["Straße", "strasse"],
    ["Æsir Œuvre Þór", "aesir oeuvre thor"],
    ["Øresund", "oresund"],
  ])("folds %j to %j", (input, expected) => {
    expect(foldForSearch(input)).toBe(expected);
  });

  it("keeps digits, punctuation and spaces", () => {
    expect(foldForSearch("@Jan_K-1. 2")).toBe("@jan_k-1. 2");
  });

  it("removes a combining mark typed as a separate character", () => {
    expect(foldForSearch("Zólw")).toBe("zolw");
  });

  it("makes a folded query match the folded name", () => {
    expect(
      foldForSearch("Łukasz Ślęzak").includes(foldForSearch("lukasz sle")),
    ).toBe(true);
  });
});
