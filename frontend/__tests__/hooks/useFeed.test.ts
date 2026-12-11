import { act, waitFor } from "@testing-library/react-native";
import type { InfiniteData } from "@tanstack/react-query";

import { markFeedStale, removeRouteFromFeed, useFeed } from "@/hooks/useFeed";
import { getFeed } from "@/lib/api/feed";
import type { FeedMapResponse, FeedPageResponse } from "@/lib/types/api";
import { axiosResponse, makeFeedRoute } from "@/test/fixtures";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/feed");

const FEED_KEY = ["feed"];
const FEED_MAP_KEY = ["feed", "map"];

function feedData(
  ...pages: FeedPageResponse[]
): InfiniteData<FeedPageResponse, string | null> {
  return {
    pages,
    pageParams: pages.map((_, index) => (index === 0 ? null : `c${index}`)),
  };
}

describe("useFeed", () => {
  it("loads pages with the cursor from the previous page until there is none", async () => {
    const first = { routes: [makeFeedRoute({ id: 1 })], nextCursor: "abc" };
    const second = { routes: [makeFeedRoute({ id: 2 })], nextCursor: null };
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(first))
      .mockResolvedValueOnce(axiosResponse(second));

    const { result } = await renderHookWithProviders(() => useFeed());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getFeed).toHaveBeenCalledWith(null);
    expect(result.current.hasNextPage).toBe(true);

    await act(() => {
      void result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));

    expect(getFeed).toHaveBeenLastCalledWith("abc");
    expect(result.current.data?.pages).toEqual([first, second]);
    expect(result.current.hasNextPage).toBe(false);
  });
});

describe("removeRouteFromFeed", () => {
  it("removes the route from every feed page and from the feed map", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      FEED_KEY,
      feedData(
        {
          routes: [makeFeedRoute({ id: 1 }), makeFeedRoute({ id: 2 })],
          nextCursor: "c1",
        },
        {
          routes: [makeFeedRoute({ id: 3 }), makeFeedRoute({ id: 1 })],
          nextCursor: null,
        },
      ),
    );
    queryClient.setQueryData<FeedMapResponse>(FEED_MAP_KEY, {
      routes: [makeFeedRoute({ id: 1 }), makeFeedRoute({ id: 4 })],
    });

    await removeRouteFromFeed(queryClient, 1);

    const feed =
      queryClient.getQueryData<InfiniteData<FeedPageResponse>>(FEED_KEY);
    expect(
      feed?.pages.map((page) => page.routes.map((route) => route.id)),
    ).toEqual([[2], [3]]);
    expect(feed?.pages.map((page) => page.nextCursor)).toEqual(["c1", null]);
    expect(
      queryClient
        .getQueryData<FeedMapResponse>(FEED_MAP_KEY)
        ?.routes.map((route) => route.id),
    ).toEqual([4]);
    expect(queryClient.getQueryState(FEED_KEY)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(FEED_MAP_KEY)?.isInvalidated).toBe(false);
  });

  it("keeps queries that were already stale marked as invalidated without refetching", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      FEED_KEY,
      feedData({ routes: [makeFeedRoute({ id: 1 })], nextCursor: null }),
    );
    queryClient.setQueryData<FeedMapResponse>(FEED_MAP_KEY, {
      routes: [makeFeedRoute({ id: 1 })],
    });
    await queryClient.invalidateQueries({
      queryKey: FEED_KEY,
      exact: true,
      refetchType: "none",
    });
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await removeRouteFromFeed(queryClient, 1);

    expect(queryClient.getQueryState(FEED_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(FEED_MAP_KEY)?.isInvalidated).toBe(false);
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: FEED_KEY,
      exact: true,
      refetchType: "none",
    });
    expect(getFeed).not.toHaveBeenCalled();
  });

  it("leaves caches that were never loaded empty", async () => {
    const queryClient = createTestQueryClient();

    await removeRouteFromFeed(queryClient, 1);

    expect(queryClient.getQueryData(FEED_KEY)).toBeUndefined();
    expect(queryClient.getQueryData(FEED_MAP_KEY)).toBeUndefined();
  });

  it("cancels in-flight feed fetches so they cannot bring the route back", async () => {
    const queryClient = createTestQueryClient();
    const cancel = jest.spyOn(queryClient, "cancelQueries");

    await removeRouteFromFeed(queryClient, 1);

    expect(cancel).toHaveBeenCalledWith({ queryKey: FEED_KEY, exact: true });
    expect(cancel).toHaveBeenCalledWith({
      queryKey: FEED_MAP_KEY,
      exact: true,
    });
  });
});

describe("markFeedStale", () => {
  it("marks the feed and the feed map invalid without refetching them", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      FEED_KEY,
      feedData({ routes: [], nextCursor: null }),
    );
    queryClient.setQueryData<FeedMapResponse>(FEED_MAP_KEY, { routes: [] });

    await markFeedStale(queryClient);

    expect(queryClient.getQueryState(FEED_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(FEED_MAP_KEY)?.isInvalidated).toBe(true);
    expect(getFeed).not.toHaveBeenCalled();
  });
});
