import { waitFor } from "@testing-library/react-native";

import { friendsQueryOptions, useFriends } from "@/hooks/useFriends";
import { getFriends } from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeFriend,
  makeUser,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friends");

describe("useFriends", () => {
  it("loads the friends list into the ['friends'] query", async () => {
    const friends = [
      makeFriend(),
      makeFriend({
        user: makeUser({ id: 3, username: "ola" }),
        favorite: true,
      }),
    ];
    jest.mocked(getFriends).mockResolvedValue(axiosResponse(friends));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useFriends(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(friends);
    expect(getFriends).toHaveBeenCalledTimes(1);
    expect(friendsQueryOptions.queryKey).toEqual(["friends"]);
    expect(queryClient.getQueryData(["friends"])).toEqual(friends);
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500, { message: "Server down" });
    jest.mocked(getFriends).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() => useFriends());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(result.current.data).toBeUndefined();
  });
});
