import { act, waitFor } from "@testing-library/react-native";

import { useUserSearch } from "@/hooks/useUserSearch";
import { searchUsers } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeSearchResult,
  makeUser,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/users");

const annaResult = makeSearchResult({
  user: makeUser({ id: 2, username: "anna" }),
});
const olaResult = makeSearchResult({
  user: makeUser({ id: 3, username: "ola" }),
});

describe("useUserSearch", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("searches right away for the first, trimmed query", async () => {
    jest.mocked(searchUsers).mockResolvedValue(axiosResponse([annaResult]));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useUserSearch("  anna "),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(searchUsers).toHaveBeenCalledWith("anna");
    expect(result.current.data).toEqual([annaResult]);
    expect(queryClient.getQueryData(["users", "search", "anna"])).toEqual([
      annaResult,
    ]);
  });

  it("waits 300 ms after the last keystroke and searches only the final text", async () => {
    jest.mocked(searchUsers).mockResolvedValue(axiosResponse([annaResult]));
    const { result, rerender } = await renderHookWithProviders(
      ({ query }: { query: string }) => useUserSearch(query),
      { initialProps: { query: "a" } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    jest.mocked(searchUsers).mockClear();

    await rerender({ query: "an" });
    await act(() => jest.advanceTimersByTime(200));
    await rerender({ query: "ann" });
    await act(() => jest.advanceTimersByTime(299));
    expect(searchUsers).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(1));
    expect(searchUsers).toHaveBeenCalledTimes(1);
    expect(searchUsers).toHaveBeenCalledWith("ann");
  });

  it("does not search again when only surrounding spaces change", async () => {
    jest.mocked(searchUsers).mockResolvedValue(axiosResponse([annaResult]));
    const { result, rerender } = await renderHookWithProviders(
      ({ query }: { query: string }) => useUserSearch(query),
      { initialProps: { query: "anna" } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await rerender({ query: "anna  " });
    await act(() => jest.advanceTimersByTime(300));

    expect(searchUsers).toHaveBeenCalledTimes(1);
  });

  it("keeps showing the previous results, marked as placeholder, while the next search loads", async () => {
    let resolveNext!: (
      value: ReturnType<typeof axiosResponse<(typeof olaResult)[]>>,
    ) => void;
    jest
      .mocked(searchUsers)
      .mockResolvedValueOnce(axiosResponse([annaResult]))
      .mockReturnValueOnce(new Promise((resolve) => (resolveNext = resolve)));
    const { result, rerender } = await renderHookWithProviders(
      ({ query }: { query: string }) => useUserSearch(query),
      { initialProps: { query: "anna" } },
    );
    await waitFor(() => expect(result.current.data).toEqual([annaResult]));
    expect(result.current.isPlaceholderData).toBe(false);

    await rerender({ query: "ola" });
    await act(() => jest.advanceTimersByTime(300));

    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true));
    expect(result.current.data).toEqual([annaResult]);

    await act(async () => resolveNext(axiosResponse([olaResult])));
    await waitFor(() => expect(result.current.data).toEqual([olaResult]));
    expect(result.current.isPlaceholderData).toBe(false);
  });

  it("exposes the API error when the search fails", async () => {
    const error = axiosError(400, {
      message: "Search query must be at most 100 characters",
    });
    jest.mocked(searchUsers).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      useUserSearch("anna"),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
