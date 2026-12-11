import { matchesChatSearch } from "@/lib/chat-search";
import {
  makeDirectChatSummary,
  makeGroupChatSummary,
  makeUser,
} from "@/test/fixtures";

const direct = makeDirectChatSummary({
  otherUser: makeUser({
    username: "gosia",
    firstName: "Małgorzata",
    lastName: "Żak",
  }),
});
const group = makeGroupChatSummary({ name: "Wycieczka do Łodzi" });

describe("matchesChatSearch", () => {
  it.each(["", "   ", "@", " @ "])(
    "matches every chat for the empty query %j",
    (query) => {
      expect(matchesChatSearch(direct, query)).toBe(true);
      expect(matchesChatSearch(group, query)).toBe(true);
    },
  );

  describe("direct chats", () => {
    it.each([
      ["malgorzata", true],
      ["ŻAK", true],
      ["gosia", true],
      ["@gos", true],
      ["@zak", false],
      ["łódź", false],
    ])("matches the other person for %j: %s", (query, expected) => {
      expect(matchesChatSearch(direct, query)).toBe(expected);
    });
  });

  describe("group chats", () => {
    it.each([
      ["wycieczka", true],
      ["do lodzi", true],
      ["  ŁODZI ", true],
      ["krakow", false],
    ])("matches the group name for %j: %s", (query, expected) => {
      expect(matchesChatSearch(group, query)).toBe(expected);
    });

    it("never matches a username search", () => {
      expect(
        matchesChatSearch(
          makeGroupChatSummary({ name: "@weekend" }),
          "@weekend",
        ),
      ).toBe(false);
    });
  });
});
