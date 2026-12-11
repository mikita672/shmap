import { waitFor } from "@testing-library/react-native";

import {
  friendActivityQueryOptions,
  useFriendActivity,
} from "@/hooks/useFriendActivity";
import { getFriendActivity } from "@/lib/api/friend-activity";
import { axiosError, axiosResponse, makeFriendActivity } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-activity");

describe("useFriendActivity", () => {
  it("loads the activity into the ['friend-activity'] query", async () => {
    const activity = [makeFriendActivity(), makeFriendActivity({ id: 21 })];
    jest.mocked(getFriendActivity).mockResolvedValue(axiosResponse(activity));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useFriendActivity(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(activity);
    expect(friendActivityQueryOptions.queryKey).toEqual(["friend-activity"]);
    expect(queryClient.getQueryData(["friend-activity"])).toEqual(activity);
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(503);
    jest.mocked(getFriendActivity).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() => useFriendActivity());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
