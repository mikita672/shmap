import { act, waitFor } from "@testing-library/react-native";

import {
  CHAT_MESSAGES_PAGE_SIZE,
  useChatMessages,
} from "@/hooks/useChatMessages";
import { getChatMessages } from "@/lib/api/chats";
import { axiosResponse, makeTextMessage } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

/** Messages newest first, as the API returns them. */
function page(fromId: number, count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeTextMessage({ id: fromId - index }),
  );
}

describe("useChatMessages", () => {
  it("loads the newest page first and pages back with the oldest id as the cursor", async () => {
    const first = page(100, CHAT_MESSAGES_PAGE_SIZE);
    const second = page(70, 3);
    jest
      .mocked(getChatMessages)
      .mockResolvedValueOnce(axiosResponse(first))
      .mockResolvedValueOnce(axiosResponse(second));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useChatMessages(9),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChatMessages).toHaveBeenCalledWith(9, null);
    expect(result.current.hasNextPage).toBe(true);

    await act(() => {
      void result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));

    expect(getChatMessages).toHaveBeenLastCalledWith(9, 71);
    expect(result.current.data?.pages).toEqual([first, second]);
    expect(result.current.hasNextPage).toBe(false);
    expect(queryClient.getQueryData(["chats", 9, "messages"])).toEqual(
      result.current.data,
    );
  });

  it("has no older page when the first page is short", async () => {
    jest.mocked(getChatMessages).mockResolvedValue(axiosResponse(page(5, 5)));

    const { result } = await renderHookWithProviders(() => useChatMessages(9));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });
});
