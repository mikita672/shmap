import { waitFor } from "@testing-library/react-native";

import { chatQueryOptions, useChat } from "@/hooks/useChat";
import { getChat } from "@/lib/api/chats";
import {
  axiosError,
  axiosResponse,
  makeChat,
  networkError,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

describe("useChat", () => {
  it("loads the chat under the ['chats', chatId] key", async () => {
    const chat = makeChat({ id: 7 });
    jest.mocked(getChat).mockResolvedValue(axiosResponse(chat));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useChat(7),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChat).toHaveBeenCalledWith(7);
    expect(result.current.data).toEqual(chat);
    expect(queryClient.getQueryData(["chats", 7])).toEqual(chat);
  });

  it("fails at once without retrying when the chat does not exist", async () => {
    jest
      .mocked(getChat)
      .mockRejectedValue(
        axiosError(404, { code: "CHAT_NOT_FOUND", message: "Chat not found" }),
      );

    const { result } = await renderHookWithProviders(() => useChat(7));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getChat).toHaveBeenCalledTimes(1);
  });
});

describe("chatQueryOptions retry policy", () => {
  const retry = chatQueryOptions(1).retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it.each([
    { failureCount: 0, error: networkError(), expected: true },
    { failureCount: 1, error: axiosError(500), expected: true },
    { failureCount: 2, error: axiosError(500), expected: false },
    {
      failureCount: 0,
      error: axiosError(404, { code: "CHAT_NOT_FOUND" }),
      expected: false,
    },
  ])(
    "retries=$expected after $failureCount failures",
    ({ failureCount, error, expected }) => {
      expect(retry(failureCount, error)).toBe(expected);
    },
  );
});
