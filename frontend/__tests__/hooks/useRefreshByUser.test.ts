import { act, renderHook } from "@testing-library/react-native";

import { useRefreshByUser } from "@/hooks/useRefreshByUser";

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useRefreshByUser", () => {
  it("is not refreshing initially", async () => {
    const { result } = await renderHook(() =>
      useRefreshByUser(jest.fn(async () => {})),
    );

    expect(result.current.isRefetchingByUser).toBe(false);
  });

  it("shows the pull-to-refresh state until the refetch settles", async () => {
    const pending = deferred();
    const refetch = jest.fn(() => pending.promise);
    const { result } = await renderHook(() => useRefreshByUser(refetch));

    let refresh!: Promise<void>;
    await act(async () => {
      refresh = result.current.refetchByUser();
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.isRefetchingByUser).toBe(true);

    await act(async () => {
      pending.resolve();
      await refresh;
    });
    expect(result.current.isRefetchingByUser).toBe(false);
  });

  it("clears the refreshing state and rethrows when the refetch fails", async () => {
    const pending = deferred();
    const { result } = await renderHook(() =>
      useRefreshByUser(() => pending.promise),
    );

    let refresh!: Promise<void>;
    await act(async () => {
      refresh = result.current.refetchByUser();
    });
    expect(result.current.isRefetchingByUser).toBe(true);

    const failure = new Error("offline");
    await act(async () => {
      pending.reject(failure);
      await expect(refresh).rejects.toBe(failure);
    });
    expect(result.current.isRefetchingByUser).toBe(false);
  });
});
