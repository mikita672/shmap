import { act, renderHook } from "@testing-library/react-native";

import { useDebouncedValue } from "@/hooks/useDebouncedValue";

describe("useDebouncedValue", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns the initial value right away", async () => {
    const { result } = await renderHook(() => useDebouncedValue("first", 300));

    expect(result.current).toBe("first");
  });

  it("updates only after the delay has passed since the last change", async () => {
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: "a" } },
    );

    await rerender({ value: "ab" });
    await act(() => jest.advanceTimersByTime(299));
    expect(result.current).toBe("a");

    await act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe("ab");
  });

  it("restarts the timer on every change, so only the last value lands", async () => {
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: "a" } },
    );

    await rerender({ value: "ab" });
    await act(() => jest.advanceTimersByTime(200));
    await rerender({ value: "abc" });
    await act(() => jest.advanceTimersByTime(200));
    expect(result.current).toBe("a");

    await act(() => jest.advanceTimersByTime(100));
    expect(result.current).toBe("abc");
  });

  it("restarts the timer when the delay changes", async () => {
    const { result, rerender } = await renderHook(
      ({ value, delay }: { value: number; delay: number }) =>
        useDebouncedValue(value, delay),
      { initialProps: { value: 1, delay: 100 } },
    );

    await rerender({ value: 2, delay: 100 });
    await act(() => jest.advanceTimersByTime(50));
    await rerender({ value: 2, delay: 500 });
    await act(() => jest.advanceTimersByTime(100));
    expect(result.current).toBe(1);

    await act(() => jest.advanceTimersByTime(400));
    expect(result.current).toBe(2);
  });

  it("cancels the pending update when unmounted", async () => {
    const setTimeoutSpy = jest.spyOn(globalThis, "setTimeout");
    const clearTimeoutSpy = jest.spyOn(globalThis, "clearTimeout");
    const { rerender, unmount } = await renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: "a" } },
    );
    setTimeoutSpy.mockClear();
    await rerender({ value: "b" });
    const callIndex = setTimeoutSpy.mock.calls.findIndex(
      ([, delay]) => delay === 300,
    );
    const pendingTimer = setTimeoutSpy.mock.results[callIndex].value;

    await unmount();

    expect(clearTimeoutSpy).toHaveBeenCalledWith(pendingTimer);
  });
});
