import { useSegments } from "expo-router";

import { useProfileScope } from "@/hooks/useProfileScope";
import { renderHookWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

describe("useProfileScope", () => {
  it.each<[string[], "tabs" | "root"]>([
    [["(tabs)", "friends"], "tabs"],
    [["(tabs)", "friends", "profile", "[username]"], "tabs"],
    [["(tabs)", "chats"], "root"],
    [["(tabs)"], "root"],
    [["user", "[username]"], "root"],
    [["chat", "[chatId]", "friends"], "root"],
    [[], "root"],
  ])("maps segments %j to the %s scope", async (segments, expected) => {
    jest.mocked(useSegments).mockReturnValue(segments as never);

    const { result } = await renderHookWithProviders(() => useProfileScope());

    expect(result.current).toBe(expected);
  });
});
