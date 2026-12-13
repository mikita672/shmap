import { waitFor } from "@testing-library/react-native";

import { useChats } from "@/hooks/useChats";
import { getChats } from "@/lib/api/chats";
import {
  axiosResponse,
  makeDirectChatSummary,
  makeGroupChatSummary,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/chats");

describe("useChats", () => {
  it("loads the chat list under ['chats']", async () => {
    const chats = [makeDirectChatSummary(), makeGroupChatSummary()];
    jest.mocked(getChats).mockResolvedValue(axiosResponse(chats));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useChats(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getChats).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual(chats);
    expect(queryClient.getQueryData(["chats"])).toEqual(chats);
  });
});
