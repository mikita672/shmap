import { getOpenChatId, setOpenChatId } from "@/lib/open-chat";

describe("open chat id", () => {
  afterEach(() => {
    setOpenChatId(null);
  });

  it("is null before any chat is opened", () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh module state
      const fresh: typeof import("@/lib/open-chat") = require("@/lib/open-chat");
      expect(fresh.getOpenChatId()).toBeNull();
    });
  });

  it("returns the chat id that was set last", () => {
    setOpenChatId(50);
    expect(getOpenChatId()).toBe(50);

    setOpenChatId(51);
    expect(getOpenChatId()).toBe(51);
  });

  it("is cleared by setting null", () => {
    setOpenChatId(50);
    setOpenChatId(null);
    expect(getOpenChatId()).toBeNull();
  });
});
