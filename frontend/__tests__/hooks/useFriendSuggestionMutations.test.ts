import { act, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import { useDismissFriendSuggestion } from "@/hooks/useFriendSuggestionMutations";
import { dismissFriendSuggestion } from "@/lib/api/friend-suggestions";
import type { FriendSuggestionResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeFriendSuggestion,
  makeUser,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-suggestions");

const anna = makeFriendSuggestion({ user: makeUser({ id: 2 }) });
const ola = makeFriendSuggestion({
  user: makeUser({ id: 3, username: "ola" }),
});

describe("useDismissFriendSuggestion", () => {
  it("dismisses the suggestion and removes it from the cached list", async () => {
    jest
      .mocked(dismissFriendSuggestion)
      .mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useDismissFriendSuggestion(),
    );
    queryClient.setQueryData(["friend-suggestions"], [anna, ola]);
    const cancel = jest.spyOn(queryClient, "cancelQueries");

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(jest.mocked(dismissFriendSuggestion).mock.calls[0][0]).toBe(2);
    expect(cancel).toHaveBeenCalledWith({ queryKey: ["friend-suggestions"] });
    expect(
      queryClient.getQueryData<FriendSuggestionResponse[]>([
        "friend-suggestions",
      ]),
    ).toEqual([ola]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("leaves the cache empty when the suggestions were never loaded", async () => {
    jest
      .mocked(dismissFriendSuggestion)
      .mockResolvedValue(axiosResponse(undefined));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useDismissFriendSuggestion(),
    );

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(["friend-suggestions"])).toBeUndefined();
  });

  it("keeps the suggestion and shows the server's message when it fails", async () => {
    jest
      .mocked(dismissFriendSuggestion)
      .mockRejectedValue(axiosError(500, { message: "Try again later" }));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useDismissFriendSuggestion(),
    );
    queryClient.setQueryData(["friend-suggestions"], [anna, ola]);

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Try again later");
    expect(queryClient.getQueryData(["friend-suggestions"])).toEqual([
      anna,
      ola,
    ]);
  });

  it("falls back to a generic message when the error has none", async () => {
    jest.mocked(dismissFriendSuggestion).mockRejectedValue(new Error(""));
    const { result } = await renderHookWithProviders(() =>
      useDismissFriendSuggestion(),
    );

    await act(() => result.current.mutate(2));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Couldn't dismiss the suggestion");
  });
});
