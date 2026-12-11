import { waitFor } from "@testing-library/react-native";

import {
  incomingRequestsQueryOptions,
  useIncomingRequests,
} from "@/hooks/useIncomingRequests";
import { getIncomingRequests } from "@/lib/api/friend-requests";
import { axiosError, axiosResponse, makeFriendRequest } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-requests");

describe("useIncomingRequests", () => {
  it("loads the incoming requests into the ['friend-requests', 'incoming'] query", async () => {
    const requests = [makeFriendRequest(), makeFriendRequest({ id: 11 })];
    jest.mocked(getIncomingRequests).mockResolvedValue(axiosResponse(requests));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useIncomingRequests(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(requests);
    expect(incomingRequestsQueryOptions.queryKey).toEqual([
      "friend-requests",
      "incoming",
    ]);
    expect(queryClient.getQueryData(["friend-requests", "incoming"])).toEqual(
      requests,
    );
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500);
    jest.mocked(getIncomingRequests).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      useIncomingRequests(),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
