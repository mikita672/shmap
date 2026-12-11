import { waitFor } from "@testing-library/react-native";

import {
  sentRequestsQueryOptions,
  useSentRequests,
} from "@/hooks/useSentRequests";
import { getSentRequests } from "@/lib/api/friend-requests";
import { axiosError, axiosResponse, makeFriendRequest } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-requests");

describe("useSentRequests", () => {
  it("loads the sent requests into the ['friend-requests', 'sent'] query", async () => {
    const requests = [makeFriendRequest({ id: 30 })];
    jest.mocked(getSentRequests).mockResolvedValue(axiosResponse(requests));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useSentRequests(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(requests);
    expect(sentRequestsQueryOptions.queryKey).toEqual([
      "friend-requests",
      "sent",
    ]);
    expect(queryClient.getQueryData(["friend-requests", "sent"])).toEqual(
      requests,
    );
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500);
    jest.mocked(getSentRequests).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() => useSentRequests());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
