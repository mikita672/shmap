import { waitFor } from "@testing-library/react-native";

import { useFeedMap } from "@/hooks/useFeedMap";
import { getFeedMap } from "@/lib/api/feed";
import { axiosResponse, makeFeedRoute } from "@/test/fixtures";
import { flushPromises, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/feed");

describe("useFeedMap", () => {
  it("loads the friends' routes for the map when enabled", async () => {
    const data = { routes: [makeFeedRoute()] };
    jest.mocked(getFeedMap).mockResolvedValue(axiosResponse(data));

    const { result, queryClient } = await renderHookWithProviders(() =>
      useFeedMap(true),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(data);
    expect(queryClient.getQueryData(["feed", "map"])).toEqual(data);
  });

  it("does not fetch while disabled", async () => {
    const { result } = await renderHookWithProviders(() => useFeedMap(false));

    await flushPromises();
    expect(getFeedMap).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});
