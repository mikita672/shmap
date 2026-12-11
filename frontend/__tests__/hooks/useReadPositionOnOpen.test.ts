import { act, waitFor } from "@testing-library/react-native";

import { useReadPositionOnOpen } from "@/hooks/useReadPositionOnOpen";
import { getChat } from "@/lib/api/chats";
import type { ChatResponse } from "@/lib/types/api";
import { axiosResponse, makeChat } from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

describe("useReadPositionOnOpen", () => {
  it("is undefined until the chat has loaded, then returns its read position", async () => {
    let respond!: () => void;
    jest.mocked(getChat).mockReturnValue(
      new Promise((resolve) => {
        respond = () =>
          resolve(axiosResponse(makeChat({ id: 3, lastReadMessageId: 41 })));
      }),
    );

    const { result } = await renderHookWithProviders(() =>
      useReadPositionOnOpen(3),
    );

    expect(result.current).toBeUndefined();
    await act(() => respond());
    await waitFor(() => expect(result.current).toBe(41));
  });

  it("returns null when nothing in the chat was read yet", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(makeChat({ id: 3, lastReadMessageId: null })),
      );

    const { result } = await renderHookWithProviders(() =>
      useReadPositionOnOpen(3),
    );

    await waitFor(() => expect(result.current).toBeNull());
  });

  it("waits for the refetch of a cached chat so the position is fresh", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      ["chats", 3],
      makeChat({ id: 3, lastReadMessageId: 10 }),
    );
    let respond!: () => void;
    jest.mocked(getChat).mockReturnValue(
      new Promise((resolve) => {
        respond = () =>
          resolve(axiosResponse(makeChat({ id: 3, lastReadMessageId: 20 })));
      }),
    );

    const { result } = await renderHookWithProviders(
      () => useReadPositionOnOpen(3),
      {
        queryClient,
      },
    );

    expect(result.current).toBeUndefined();
    await act(() => respond());
    await waitFor(() => expect(result.current).toBe(20));
  });

  it("keeps the position from opening even when the chat is read later", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(
        axiosResponse(makeChat({ id: 3, lastReadMessageId: 5 })),
      );
    const { result, queryClient } = await renderHookWithProviders(() =>
      useReadPositionOnOpen(3),
    );
    await waitFor(() => expect(result.current).toBe(5));

    await act(() => {
      queryClient.setQueryData<ChatResponse>(["chats", 3], (chat) =>
        chat ? { ...chat, lastReadMessageId: 99 } : chat,
      );
    });

    expect(
      queryClient.getQueryData<ChatResponse>(["chats", 3])?.lastReadMessageId,
    ).toBe(99);
    expect(result.current).toBe(5);
  });
});
