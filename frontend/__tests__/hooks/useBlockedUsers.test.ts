import { waitFor } from "@testing-library/react-native";

import {
  blockedUsersQueryOptions,
  useBlockedUsers,
} from "@/hooks/useBlockedUsers";
import { getBlockedUsers } from "@/lib/api/blocks";
import {
  axiosError,
  axiosResponse,
  makeBlockedUser,
  makeUser,
} from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/blocks");

describe("useBlockedUsers", () => {
  it("loads the blocked users into the ['blocks'] query", async () => {
    const blocked = [
      makeBlockedUser(),
      makeBlockedUser({ user: makeUser({ id: 9 }) }),
    ];
    jest.mocked(getBlockedUsers).mockResolvedValue(axiosResponse(blocked));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useBlockedUsers(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(blocked);
    expect(blockedUsersQueryOptions.queryKey).toEqual(["blocks"]);
    expect(queryClient.getQueryData(["blocks"])).toEqual(blocked);
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500);
    jest.mocked(getBlockedUsers).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() => useBlockedUsers());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
