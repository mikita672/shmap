import { renderHook } from "@testing-library/react-native";

import { useAuth } from "@/hooks/useAuth";
import { renderHookWithProviders } from "@/test/utils";

describe("useAuth", () => {
  it("returns the value of the surrounding AuthProvider", async () => {
    const { result, auth } = await renderHookWithProviders(() => useAuth(), {
      auth: { isAuthenticated: false, pendingRedirect: "/chats" },
    });

    expect(result.current).toBe(auth);
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.pendingRedirect).toBe("/chats");
  });

  it("throws a clear error when used outside an AuthProvider", async () => {
    // React logs the render error before rethrowing it.
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(renderHook(() => useAuth())).rejects.toThrow(
      "useAuth must be used within an AuthProvider",
    );
    consoleError.mockRestore();
  });
});
