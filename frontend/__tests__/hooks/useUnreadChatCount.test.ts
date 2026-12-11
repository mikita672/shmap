import { waitFor } from "@testing-library/react-native";

import { useUnreadChatCount } from "@/hooks/useUnreadChatCount";
import { getUnreadChatCount } from "@/lib/api/chats";
import { axiosResponse } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

describe("useUnreadChatCount", () => {
  it("returns the total count of unread chats", async () => {
    jest
      .mocked(getUnreadChatCount)
      .mockResolvedValue(axiosResponse({ count: 4 }));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useUnreadChatCount(),
    );

    await waitFor(() => expect(result.current.data).toBe(4));
    expect(queryClient.getQueryData(["chats", "unread", "count"])).toBe(4);
  });
});
