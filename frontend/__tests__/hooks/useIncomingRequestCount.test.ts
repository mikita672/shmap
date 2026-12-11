import { waitFor } from "@testing-library/react-native";

import {
  incomingRequestCountQueryOptions,
  useIncomingRequestCount,
} from "@/hooks/useIncomingRequestCount";
import { getIncomingRequestCount } from "@/lib/api/friend-requests";
import { axiosError, axiosResponse } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/friend-requests");

describe("useIncomingRequestCount", () => {
  it("returns only the count number from the response", async () => {
    jest
      .mocked(getIncomingRequestCount)
      .mockResolvedValue(axiosResponse({ count: 4 }));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useIncomingRequestCount(),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBe(4);
    expect(incomingRequestCountQueryOptions.queryKey).toEqual([
      "friend-requests",
      "incoming",
      "count",
    ]);
    expect(
      queryClient.getQueryData(["friend-requests", "incoming", "count"]),
    ).toBe(4);
  });

  it("exposes the API error when the request fails", async () => {
    const error = axiosError(500);
    jest.mocked(getIncomingRequestCount).mockRejectedValue(error);

    const { result } = await renderHookWithProviders(() =>
      useIncomingRequestCount(),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
  });
});
