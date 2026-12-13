import { hasSearchText, matchesFriendSearch } from "@/lib/friend-search";
import { makeUser } from "@/test/fixtures";

const lukasz = {
  user: makeUser({
    username: "lukasz.s",
    firstName: "Łukasz",
    lastName: "Ślęzak",
  }),
};

describe("matchesFriendSearch", () => {
  it.each([
    ["Łukasz", true],
    ["lukasz", true],
    ["  ŁUKASZ  ", true],
    ["slezak", true],
    ["łukasz ślęzak", true],
    ["asz Śl", true],
    ["lukasz.s", true],
    ["z.s", true],
    ["", true],
    ["anna", false],
    ["ślęzak łukasz", false],
  ])("matches name or username for %j: %s", (query, expected) => {
    expect(matchesFriendSearch(lukasz, query)).toBe(expected);
  });

  it.each([
    ["@luk", true],
    ["@ luk", true],
    ["@Łuk", true],
    ["@lukasz.s", true],
    ["@", true],
    ["@asz", false],
    ["@slezak", false],
  ])("matches only the start of the username for %j: %s", (query, expected) => {
    expect(matchesFriendSearch(lukasz, query)).toBe(expected);
  });
});

describe("hasSearchText", () => {
  it.each([
    ["", false],
    ["   ", false],
    ["@", false],
    [" @  ", false],
    ["a", true],
    ["@a", true],
    ["  anna ", true],
    ["a@", true],
  ])("returns %s for %j", (query, expected) => {
    expect(hasSearchText(query)).toBe(expected);
  });
});
