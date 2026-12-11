import { useRefreshOnFocus } from "@/hooks/useRefreshOnFocus";
import { renderHookWithProviders } from "@/test/utils";

import { refocus } from "./focus.helpers";

jest.mock(
  "expo-router",
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("./focus.helpers").expoRouterWithRefocus,
);

describe("useRefreshOnFocus", () => {
  it("does not refetch on the first focus, when the query has just loaded", async () => {
    const refetch = jest.fn();

    await renderHookWithProviders(() => useRefreshOnFocus(refetch));

    expect(refetch).not.toHaveBeenCalled();
  });

  it("refetches every time the screen is focused again", async () => {
    const refetch = jest.fn();
    await renderHookWithProviders(() => useRefreshOnFocus(refetch));

    await refocus();
    expect(refetch).toHaveBeenCalledTimes(1);

    await refocus();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("calls the latest refetch function on the next focus", async () => {
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = await renderHookWithProviders(
      ({ refetch }: { refetch: () => unknown }) => useRefreshOnFocus(refetch),
      { initialProps: { refetch: first } },
    );
    await refocus();
    first.mockClear();

    await rerender({ refetch: second });
    second.mockClear();
    await refocus();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("skips the first focus again after the screen remounts", async () => {
    const refetch = jest.fn();
    const first = await renderHookWithProviders(() =>
      useRefreshOnFocus(refetch),
    );
    await refocus();
    await first.unmount();
    refetch.mockClear();

    await renderHookWithProviders(() => useRefreshOnFocus(refetch));

    expect(refetch).not.toHaveBeenCalled();
  });
});
