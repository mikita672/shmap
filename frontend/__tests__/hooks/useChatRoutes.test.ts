import { waitFor } from "@testing-library/react-native";

import { chatRoutesQueryOptions, useChatRoutes } from "@/hooks/useChatRoutes";
import { getChatRoutes } from "@/lib/api/routes";
import {
  axiosError,
  axiosResponse,
  makeRouteSummary,
  networkError,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/routes");

describe("useChatRoutes", () => {
  it("loads the chat's routes under ['chats', chatId, 'routes']", async () => {
    const routes = [makeRouteSummary({ id: 1 }), makeRouteSummary({ id: 2 })];
    jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse(routes));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useChatRoutes(5),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChatRoutes).toHaveBeenCalledWith(5);
    expect(result.current.data).toEqual(routes);
    expect(queryClient.getQueryData(["chats", 5, "routes"])).toEqual(routes);
  });

  it("does not retry when the chat is gone", async () => {
    jest
      .mocked(getChatRoutes)
      .mockRejectedValue(axiosError(404, { code: "CHAT_NOT_FOUND" }));

    const { result } = await renderHookWithProviders(() => useChatRoutes(5));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getChatRoutes).toHaveBeenCalledTimes(1);
  });
});

describe("chatRoutesQueryOptions retry policy", () => {
  const retry = chatRoutesQueryOptions(1).retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it.each([
    { failureCount: 0, error: networkError(), expected: true },
    { failureCount: 1, error: axiosError(503), expected: true },
    { failureCount: 2, error: axiosError(503), expected: false },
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
