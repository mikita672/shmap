import { router, useSegments } from "expo-router";

import { profileQueryOptions } from "@/hooks/useProfile";
import { useOpenProfile } from "@/hooks/useOpenProfile";
import { getMe } from "@/lib/api/users";
import { makeProfile, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

const me = makeProfile({ id: 1, username: "jan" });
const anna = makeUser({ id: 2, username: "anna" });

function clientWithMe() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(profileQueryOptions.queryKey, me);
  return queryClient;
}

describe("useOpenProfile", () => {
  beforeEach(() => {
    // The profile is seeded; a background refetch never resolves.
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
  });

  it("opens your own profile tab when you tap yourself", async () => {
    jest.mocked(useSegments).mockReturnValue(["(tabs)", "friends"] as never);
    const { result } = await renderHookWithProviders(() => useOpenProfile(), {
      queryClient: clientWithMe(),
    });

    result.current(makeUser({ id: 1, username: "jan" }));

    expect(router.push).toHaveBeenCalledWith("/profile");
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("opens someone else inside the Friends tab when you are in it", async () => {
    jest
      .mocked(useSegments)
      .mockReturnValue(["(tabs)", "friends", "index"] as never);
    const { result } = await renderHookWithProviders(() => useOpenProfile(), {
      queryClient: clientWithMe(),
    });

    result.current(anna);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it("opens someone else on the root stack from anywhere else (e.g. a chat)", async () => {
    jest.mocked(useSegments).mockReturnValue(["chat", "[chatId]"] as never);
    const { result } = await renderHookWithProviders(() => useOpenProfile(), {
      queryClient: clientWithMe(),
    });

    result.current(anna);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/user/[username]",
      params: { username: "anna" },
    });
  });

  it("treats everyone as someone else while your own profile is still loading", async () => {
    jest.mocked(useSegments).mockReturnValue(["user", "[username]"] as never);
    const { result } = await renderHookWithProviders(() => useOpenProfile());

    result.current(makeUser({ id: 1, username: "jan" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/user/[username]",
      params: { username: "jan" },
    });
  });
});
