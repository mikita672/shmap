import { waitFor } from "@testing-library/react-native";

import {
  friendSuggestionsQueryOptions,
  useFriendSuggestions,
} from "@/hooks/useFriendSuggestions";
import { getFriendSuggestions } from "@/lib/api/friend-suggestions";
import {
  axiosError,
  axiosResponse,
  makeFriendSuggestion,
  makeUser,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-suggestions");

describe("useFriendSuggestions", () => {
  it("loads the suggestions into the ['friend-suggestions'] query", async () => {
    const suggestions = [
      makeFriendSuggestion(),
      makeFriendSuggestion({
        user: makeUser({ id: 7 }),
        mutualFriendsCount: 4,
      }),
    ];
    jest
      .mocked(getFriendSuggestions)
      .mockResolvedValue(axiosResponse(suggestions));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useFriendSuggestions(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(suggestions);
    expect(friendSuggestionsQueryOptions.queryKey).toEqual([
      "friend-suggestions",
    ]);
    expect(queryClient.getQueryData(["friend-suggestions"])).toEqual(
      suggestions,
    );
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500);
    jest.mocked(getFriendSuggestions).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      useFriendSuggestions(),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
