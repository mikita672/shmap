import { parseMemberIds } from "@/lib/member-ids";

describe("parseMemberIds", () => {
  it.each([undefined, ""])("returns an empty list for %j", (raw) => {
    expect(parseMemberIds(raw)).toEqual([]);
  });

  it.each([
    ["2", [2]],
    ["2,3,4", [2, 3, 4]],
    [" 2 , 3 ", [2, 3]],
    ["2,,3", [2, 3]],
    ["2,abc,3", [2, 3]],
    ["0,-1,5", [5]],
  ])("parses the comma list %j", (raw, expected) => {
    expect(parseMemberIds(raw)).toEqual(expected);
  });

  it.each([
    ["[2,3]", [2, 3]],
    ['["2","3"]', [2, 3]],
    ["[]", []],
    ['[2,"x",null,0,-4,7]', [2, 7]],
  ])("parses the JSON array %j", (raw, expected) => {
    expect(parseMemberIds(raw)).toEqual(expected);
  });

  it.each(["[2,3", "[not json]"])(
    "returns an empty list for malformed JSON %j",
    (raw) => {
      expect(parseMemberIds(raw)).toEqual([]);
    },
  );
});
