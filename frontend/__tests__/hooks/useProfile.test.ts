import { waitFor } from "@testing-library/react-native";

import { profileQueryOptions, useProfile } from "@/hooks/useProfile";
import { getMe } from "@/lib/api/users";
import { axiosError, axiosResponse, makeProfile } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/users");

describe("useProfile", () => {
  it("loads the signed-in user's profile into the ['users', 'me'] query", async () => {
    const profile = makeProfile({ bio: "Walker" });
    jest.mocked(getMe).mockResolvedValue(axiosResponse(profile));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useProfile(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(profile);
    expect(profileQueryOptions.queryKey).toEqual(["users", "me"]);
    expect(queryClient.getQueryData(["users", "me"])).toEqual(profile);
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(401);
    jest.mocked(getMe).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() => useProfile());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
