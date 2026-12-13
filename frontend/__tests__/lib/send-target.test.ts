import { sendTargetKey } from "@/lib/send-target";

describe("sendTargetKey", () => {
  it("builds a key for a group chat from its chat id", () => {
    expect(sendTargetKey({ kind: "group", chatId: 51 })).toBe("group-51");
  });

  it("builds a key for a friend from their user id", () => {
    expect(sendTargetKey({ kind: "friend", userId: 2 })).toBe("friend-2");
  });

  it("keeps a group and a friend with the same number apart", () => {
    expect(sendTargetKey({ kind: "group", chatId: 7 })).not.toBe(
      sendTargetKey({ kind: "friend", userId: 7 }),
    );
  });
});
