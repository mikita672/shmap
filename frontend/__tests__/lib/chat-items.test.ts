import {
  buildChatItems,
  findFirstUnreadId,
  type ChatItem,
  type OutgoingMessage,
} from "@/lib/chat-items";
import type { ChatMessageResponse } from "@/lib/types/api";
import { makePlace, makeTextMessage, makeUser } from "@/test/fixtures";

import { localIso, localMs } from "./local-time.helpers";

const ME = 1;
const anna = makeUser({ id: 2 });
const piotr = makeUser({ id: 3, firstName: "Piotr" });
const meUser = makeUser({ id: ME });

// Thursday 15 January 2026, 12:00 local time.
const NOW = localMs(2026, 1, 15, 12, 0);

function message(
  id: number,
  sender = anna,
  createdAt = localIso(2026, 1, 15, 10, 0),
  clientId: string | null = null,
): ChatMessageResponse {
  return makeTextMessage({
    id,
    sender,
    createdAt,
    clientId,
    text: `message ${id}`,
  });
}

function outgoing(
  submittedAt: number,
  clientId?: string,
  failed = false,
): OutgoingMessage {
  return {
    submittedAt,
    content: { text: `draft ${submittedAt}`, clientId },
    failed,
  };
}

/** A compact view of the items: kind, key and the run flags of messages. */
function summary(items: ChatItem[]) {
  return items.map((item) => {
    if (item.kind === "message") {
      return `${item.key} first=${item.isFirstInRun} last=${item.isLastInRun}`;
    }
    if (item.kind === "day") return `${item.key} ${item.label}`;
    return item.key;
  });
}

describe("findFirstUnreadId", () => {
  // Messages are ordered newest first, as the chat screen loads them.
  const messages = [
    message(14),
    message(13, meUser),
    message(12),
    message(11),
    message(10),
  ];

  it("returns the oldest message that was unread when the chat opened", () => {
    expect(findFirstUnreadId(messages, 10, 14, ME, false)).toBe(11);
  });

  it("treats every message as unread when nothing was read yet", () => {
    expect(findFirstUnreadId(messages, null, 14, ME, false)).toBe(10);
  });

  it("returns null when everything was read", () => {
    expect(findFirstUnreadId(messages, 14, 14, ME, false)).toBeNull();
  });

  it("ignores messages that arrived after the chat opened", () => {
    expect(findFirstUnreadId(messages, 12, 12, ME, false)).toBeNull();
    expect(findFirstUnreadId(messages, 11, 12, ME, false)).toBe(12);
  });

  it("ignores my own messages", () => {
    const mine = [message(14), message(13, meUser), message(12)];
    expect(findFirstUnreadId(mine, 12, 13, ME, false)).toBeNull();
    expect(findFirstUnreadId(mine, 12, 14, ME, false)).toBe(14);
  });

  it("returns null when the first unread could be on an older page that is not loaded", () => {
    expect(findFirstUnreadId(messages, null, 14, ME, true)).toBeNull();
  });

  it("returns the id when the oldest loaded message is the very first message", () => {
    expect(findFirstUnreadId(messages, null, 14, ME, false)).toBe(10);
  });

  it("returns the id when the first unread is not the oldest loaded message", () => {
    expect(findFirstUnreadId(messages, 10, 14, ME, true)).toBe(11);
  });

  it("returns null for an empty chat", () => {
    expect(findFirstUnreadId([], null, 0, ME, false)).toBeNull();
  });
});

describe("buildChatItems", () => {
  it("returns no items for an empty chat", () => {
    expect(buildChatItems([], NOW)).toEqual([]);
  });

  it("shows a single message with a day label above it", () => {
    const only = message(10);

    expect(buildChatItems([only], NOW)).toEqual([
      {
        kind: "message",
        key: "message-10",
        message: only,
        isFirstInRun: true,
        isLastInRun: true,
      },
      { kind: "day", key: "day-10", label: "Today" },
    ]);
  });

  it("groups consecutive messages of one sender on one day into a run", () => {
    const items = buildChatItems([message(12), message(11), message(10)], NOW);

    expect(summary(items)).toEqual([
      "message-12 first=false last=true",
      "message-11 first=false last=false",
      "message-10 first=true last=false",
      "day-10 Today",
    ]);
  });

  it("starts a new run when the sender changes", () => {
    const items = buildChatItems(
      [message(12, piotr), message(11), message(10)],
      NOW,
    );

    expect(summary(items)).toEqual([
      "message-12 first=true last=true",
      "message-11 first=false last=true",
      "message-10 first=true last=false",
      "day-10 Today",
    ]);
  });

  it("starts a new run and adds a day label when the day changes", () => {
    const items = buildChatItems(
      [
        message(13, anna, localIso(2026, 1, 15, 8, 0)),
        message(12, anna, localIso(2026, 1, 14, 22, 0)),
        message(11, anna, localIso(2026, 1, 13, 9, 0)),
        message(10, anna, localIso(2025, 12, 1, 9, 0)),
      ],
      NOW,
    );

    expect(summary(items)).toEqual([
      "message-13 first=true last=true",
      "day-13 Today",
      "message-12 first=true last=true",
      "day-12 Yesterday",
      "message-11 first=true last=true",
      "day-11 Tue",
      "message-10 first=true last=true",
      "day-10 1 Dec 2025",
    ]);
  });

  it("puts the unread divider above the first unread message and splits the run there", () => {
    const items = buildChatItems(
      [message(13), message(12), message(11)],
      NOW,
      [],
      12,
    );

    expect(summary(items)).toEqual([
      "message-13 first=false last=true",
      "message-12 first=true last=false",
      "unread",
      "message-11 first=true last=true",
      "day-11 Today",
    ]);
  });

  it("puts the unread divider below the day label of the first unread message", () => {
    const items = buildChatItems([message(11)], NOW, [], 11);

    expect(summary(items)).toEqual([
      "message-11 first=true last=true",
      "unread",
      "day-11 Today",
    ]);
  });

  it("shows pending messages newest first, below the delivered ones", () => {
    const older = outgoing(1_000, "client-a");
    const newer = outgoing(2_000, "client-b", true);

    const items = buildChatItems([message(10)], NOW, [older, newer]);

    expect(items.slice(0, 2)).toEqual([
      { kind: "outgoing", key: "outgoing-client-b", message: newer },
      { kind: "outgoing", key: "outgoing-client-a", message: older },
    ]);
    expect(summary(items.slice(2))).toEqual([
      "message-10 first=true last=true",
      "day-10 Today",
    ]);
  });

  it("hides a pending message once the delivered message with its client id is loaded", () => {
    const delivered = message(
      10,
      meUser,
      localIso(2026, 1, 15, 10, 0),
      "client-a",
    );
    const pending = outgoing(1_000, "client-a");
    const other = outgoing(2_000, "client-b");

    const items = buildChatItems([delivered], NOW, [pending, other]);

    expect(items.filter((item) => item.kind === "outgoing")).toEqual([
      { kind: "outgoing", key: "outgoing-client-b", message: other },
    ]);
  });

  it("keys a pending message without a client id by its submit time and always shows it", () => {
    const delivered = message(
      10,
      meUser,
      localIso(2026, 1, 15, 10, 0),
      "client-a",
    );
    const pending: OutgoingMessage = {
      submittedAt: 1_500,
      content: { place: makePlace() },
      failed: false,
    };

    expect(buildChatItems([delivered], NOW, [pending])[0]).toEqual({
      kind: "outgoing",
      key: "outgoing-1500",
      message: pending,
    });
  });

  it("does not reorder the pending messages it is given", () => {
    const pending = [outgoing(1_000), outgoing(3_000), outgoing(2_000)];

    buildChatItems([], NOW, pending);

    expect(pending.map((item) => item.submittedAt)).toEqual([
      1_000, 3_000, 2_000,
    ]);
  });
});
