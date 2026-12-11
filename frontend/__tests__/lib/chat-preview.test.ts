import {
  getChatName,
  getChatPreview,
  getChatTitle,
  getMessagePreview,
} from "@/lib/chat-preview";
import {
  makeChat,
  makeDirectChatSummary,
  makeGroupChatSummary,
  makePlace,
  makePlaceMessage,
  makeRouteMessage,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";

const me = makeUser({ id: 1, firstName: "Jan", lastName: "Kowalski" });
const anna = makeUser({ id: 2, firstName: "Anna", lastName: "Nowak" });
const piotr = makeUser({ id: 3, firstName: "Piotr", lastName: "Zieliński" });

describe("getChatName", () => {
  it("uses the group name for a group chat", () => {
    expect(getChatName(makeGroupChatSummary({ name: "Weekend crew" }))).toBe(
      "Weekend crew",
    );
  });

  it("uses the other person's full name for a direct chat", () => {
    expect(getChatName(makeDirectChatSummary({ otherUser: piotr }))).toBe(
      "Piotr Zieliński",
    );
  });
});

describe("getChatTitle", () => {
  it("uses the group name for a group chat", () => {
    expect(
      getChatTitle(makeChat({ type: "GROUP", name: "Weekend crew" })),
    ).toBe("Weekend crew");
  });

  it("uses the first listed member's full name for a direct chat", () => {
    // The API lists only the other members of the chat.
    expect(
      getChatTitle(makeChat({ type: "DIRECT", name: null, members: [anna] })),
    ).toBe("Anna Nowak");
  });

  it("is empty for a direct chat without other members", () => {
    expect(
      getChatTitle(makeChat({ type: "DIRECT", name: null, members: [] })),
    ).toBe("");
  });
});

describe("getMessagePreview", () => {
  it("shows the text of a text message", () => {
    expect(getMessagePreview(makeTextMessage({ text: "See you at 6" }))).toBe(
      "See you at 6",
    );
  });

  it("shows a pin and the place name for a place message", () => {
    expect(
      getMessagePreview(
        makePlaceMessage({ place: makePlace({ name: "Wawel" }) }),
      ),
    ).toBe("📍 Wawel");
  });

  it("shows a map and the route name for a route message", () => {
    expect(
      getMessagePreview(
        makeRouteMessage({ route: { id: 300, name: "Old Town walk" } }),
      ),
    ).toBe("🗺️ Old Town walk");
  });

  it("shows the route name of a deleted route", () => {
    expect(
      getMessagePreview(
        makeRouteMessage({ route: { id: null, name: "Gone" } }),
      ),
    ).toBe("🗺️ Gone");
  });
});

describe("getChatPreview", () => {
  it("says there are no messages when the chat is empty", () => {
    expect(
      getChatPreview(makeDirectChatSummary({ lastMessage: null }), me.id),
    ).toBe("No messages yet");
  });

  it("prefixes my own last message with You", () => {
    const chat = makeGroupChatSummary({
      lastMessage: makeTextMessage({ sender: me, text: "On my way" }),
    });
    expect(getChatPreview(chat, me.id)).toBe("You: On my way");
  });

  it("prefixes another member's message in a group with their first name", () => {
    const chat = makeGroupChatSummary({
      lastMessage: makePlaceMessage({
        sender: piotr,
        place: makePlace({ name: "Wawel" }),
      }),
    });
    expect(getChatPreview(chat, me.id)).toBe("Piotr: 📍 Wawel");
  });

  it("shows the other person's message in a direct chat without a prefix", () => {
    const chat = makeDirectChatSummary({
      otherUser: anna,
      lastMessage: makeTextMessage({ sender: anna, text: "Hi!" }),
    });
    expect(getChatPreview(chat, me.id)).toBe("Hi!");
  });

  it("never adds the You prefix while my id is unknown", () => {
    const chat = makeDirectChatSummary({
      lastMessage: makeTextMessage({ sender: me, text: "Hi!" }),
    });
    expect(getChatPreview(chat)).toBe("Hi!");
  });
});
