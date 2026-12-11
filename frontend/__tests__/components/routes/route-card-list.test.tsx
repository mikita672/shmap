import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import type { QueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { RouteCardList } from "@/components/routes/route-card-list";
import { feedQueryOptions, useFeed } from "@/hooks/useFeed";
import { getFeed } from "@/lib/api/feed";
import { getMe } from "@/lib/api/users";
import type { FeedPageResponse, UserSummaryResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeFeedRoute,
  makeProfile,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { isRefreshing, pullToRefresh } from "./routes.helpers";

jest.mock("@/lib/api/feed");
jest.mock("@/lib/api/users");
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const me = makeProfile({ id: 1 });
const anna = makeUser({ id: 2, firstName: "Anna", lastName: "Nowak" });

function page(
  ids: number[],
  nextCursor: string | null = null,
): FeedPageResponse {
  return {
    routes: ids.map((id) =>
      makeFeedRoute({ id, name: `Route ${id}`, participants: [anna] }),
    ),
    nextCursor,
  };
}

interface HarnessProps {
  queryKey?: readonly unknown[];
  onAuthorPress?: (user: UserSummaryResponse) => void;
  onRefreshed?: () => void;
}

function Harness({
  queryKey = feedQueryOptions.queryKey,
  onAuthorPress,
  onRefreshed,
}: HarnessProps) {
  const query = useFeed();
  return (
    <RouteCardList
      query={query}
      queryKey={queryKey}
      errorMessage="Couldn't load routes"
      empty={<Text>No routes from friends</Text>}
      onAuthorPress={onAuthorPress}
      onRefreshed={onRefreshed}
    />
  );
}

// The static map previews keep their images cached for 30 minutes (their own gcTime), so
// the clients are cleared after each test to drop those timers.
const queryClients: QueryClient[] = [];

afterEach(() => {
  queryClients.splice(0).forEach((queryClient) => queryClient.clear());
});

function renderList(props: HarnessProps = {}) {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  const queryClient = createTestQueryClient();
  queryClients.push(queryClient);
  queryClient.setQueryData(["users", "me"], me);
  return renderWithProviders(<Harness {...props} />, { queryClient });
}

function scrollView() {
  const [node] = screen.container.queryAll((n) => n.type === "RCTScrollView");
  return node;
}

async function reachEnd() {
  await fireEvent(scrollView(), "endReached");
}

function cardNames() {
  return screen
    .getAllByRole("button", { name: /^Open route / })
    .map((card) => card.props.accessibilityLabel);
}

function spinners() {
  return screen.container.queryAll((node) => node.type === "ActivityIndicator");
}

describe("RouteCardList", () => {
  it("shows a spinner while the first page loads", async () => {
    jest.mocked(getFeed).mockReturnValue(new Promise(() => {}));
    await renderList();

    expect(spinners()).toHaveLength(1);
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("shows the error with a retry when the first page fails", async () => {
    jest
      .mocked(getFeed)
      .mockRejectedValueOnce(axiosError(500, { message: "Feed is down" }))
      .mockResolvedValueOnce(axiosResponse(page([300])));
    await renderList();

    expect(await screen.findByText("Feed is down")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", { name: "Open route Route 300" }),
    ).toBeOnTheScreen();
  });

  it("falls back to the screen's error message", async () => {
    jest.mocked(getFeed).mockRejectedValue(new Error(""));
    await renderList();

    expect(await screen.findByText("Couldn't load routes")).toBeOnTheScreen();
  });

  it("shows the routes as cards that open the route", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([300, 301])));
    await renderList();

    await screen.findByRole("button", { name: "Open route Route 300" });
    expect(cardNames()).toEqual([
      "Open route Route 300",
      "Open route Route 301",
    ]);
    expect(
      screen.queryByRole("button", { name: "Open Anna Nowak's profile" }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Route 301" }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/route/[routeId]",
      params: { routeId: "301" },
    });
  });

  it("opens the author's profile", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([300])));
    const onAuthorPress = jest.fn();
    await renderList({ onAuthorPress });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Open Anna Nowak's profile" }),
    );

    expect(onAuthorPress).toHaveBeenCalledWith(anna);
  });

  it("shows the empty state when there are no routes", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([])));
    await renderList();

    expect(await screen.findByText("No routes from friends")).toBeOnTheScreen();
  });

  it("does not claim emptiness while more pages may hold routes", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([], "next")));
    await renderList();

    await waitFor(() => expect(scrollView()).toBeDefined());
    expect(screen.queryByText("No routes from friends")).not.toBeOnTheScreen();
  });

  it("loads the next page at the end of the list", async () => {
    let resolveNext!: (value: unknown) => void;
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300], "cursor-1")))
      .mockReturnValueOnce(
        new Promise((resolve) => (resolveNext = resolve)) as never,
      );
    await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });

    await reachEnd();

    expect(getFeed).toHaveBeenLastCalledWith("cursor-1");
    await waitFor(() => expect(spinners()).toHaveLength(1));

    // Further end-reached events while the page loads do nothing.
    await reachEnd();
    expect(getFeed).toHaveBeenCalledTimes(2);

    await act(async () => resolveNext(axiosResponse(page([301]))));

    await waitFor(() =>
      expect(cardNames()).toEqual([
        "Open route Route 300",
        "Open route Route 301",
      ]),
    );
    expect(spinners()).toHaveLength(0);
  });

  it("stops at the last page", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([300])));
    await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });

    await reachEnd();

    expect(getFeed).toHaveBeenCalledTimes(1);
  });

  it("offers a retry when the next page fails", async () => {
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300], "cursor-1")))
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValueOnce(axiosResponse(page([301])));
    await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });

    await reachEnd();
    expect(
      await screen.findByText("Couldn't load more routes"),
    ).toBeOnTheScreen();

    // No automatic retries from scrolling after a failed page.
    await reachEnd();
    expect(getFeed).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    await screen.findByRole("button", { name: "Open route Route 301" });
    expect(getFeed).toHaveBeenLastCalledWith("cursor-1");
    expect(
      screen.queryByText("Couldn't load more routes"),
    ).not.toBeOnTheScreen();
  });

  it("starts over when the next page's cursor is rejected", async () => {
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300], "cursor-1")))
      .mockRejectedValueOnce(
        axiosError(400, { code: "VALIDATION_FAILED", message: "Bad cursor" }),
      )
      .mockResolvedValueOnce(axiosResponse(page([310])));
    await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });

    await reachEnd();
    await fireEvent.press(await screen.findByRole("button", { name: "Retry" }));

    await screen.findByRole("button", { name: "Open route Route 310" });
    expect(getFeed).toHaveBeenLastCalledWith(null);
    expect(cardNames()).toEqual(["Open route Route 310"]);
  });

  it("refreshes from the first page only on pull", async () => {
    let resolveRefresh!: (value: unknown) => void;
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300], "cursor-1")))
      .mockResolvedValueOnce(axiosResponse(page([301])))
      .mockReturnValueOnce(
        new Promise((resolve) => (resolveRefresh = resolve)) as never,
      );
    const onRefreshed = jest.fn();
    const { queryClient } = await renderList({ onRefreshed });
    await screen.findByRole("button", { name: "Open route Route 300" });
    await reachEnd();
    await screen.findByRole("button", { name: "Open route Route 301" });

    await pullToRefresh();

    expect(isRefreshing()).toBe(true);
    expect(
      queryClient.getQueryData<{ pages: FeedPageResponse[] }>(["feed"])?.pages,
    ).toHaveLength(1);
    expect(getFeed).toHaveBeenLastCalledWith(null);

    await act(async () => resolveRefresh(axiosResponse(page([299, 300], "c"))));

    expect(isRefreshing()).toBe(false);
    expect(onRefreshed).toHaveBeenCalledTimes(1);
    expect(cardNames()).toEqual([
      "Open route Route 299",
      "Open route Route 300",
    ]);
  });

  it("does not load more while a refresh is running", async () => {
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300], "cursor-1")))
      .mockReturnValueOnce(new Promise(() => {}));
    await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });

    await pullToRefresh();
    await reachEnd();

    expect(getFeed).toHaveBeenCalledTimes(2);
    expect(getFeed).toHaveBeenLastCalledWith(null);
  });

  it("still refreshes when the cached pages were cleared meanwhile", async () => {
    jest
      .mocked(getFeed)
      .mockResolvedValueOnce(axiosResponse(page([300])))
      .mockResolvedValueOnce(axiosResponse(page([301])));
    const onRefreshed = jest.fn();
    const { queryClient } = await renderList({ onRefreshed });
    await screen.findByRole("button", { name: "Open route Route 300" });

    queryClient.removeQueries({ queryKey: ["feed"], exact: true });
    await pullToRefresh();

    await waitFor(() => expect(onRefreshed).toHaveBeenCalledTimes(1));
    expect(getFeed).toHaveBeenCalledTimes(2);
  });

  it("refetches stale pages when the screen is focused again", async () => {
    jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([300])));
    const view = await renderList();
    await screen.findByRole("button", { name: "Open route Route 300" });
    const refetchQueries = jest.spyOn(view.queryClient, "refetchQueries");

    // The shared expo-router mock re-runs a focus effect whose callback changed; a new
    // queryKey array stands for the screen gaining focus again.
    await view.rerender(<Harness queryKey={["feed"]} />);

    expect(refetchQueries).toHaveBeenCalledWith({
      queryKey: ["feed"],
      exact: true,
      stale: true,
    });
  });

  it("updates relative times every 30 seconds and stops on unmount", async () => {
    jest.useFakeTimers({ now: new Date("2026-01-15T10:00:20Z") });
    try {
      jest.mocked(getFeed).mockResolvedValue(axiosResponse(page([300])));
      const view = await renderList();
      await screen.findByRole("button", { name: "Open route Route 300" });
      expect(screen.getByText(/just now/)).toBeOnTheScreen();

      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });

      expect(screen.getByText(/1m ago/)).toBeOnTheScreen();

      const clearInterval = jest.spyOn(globalThis, "clearInterval");
      await view.unmount();
      expect(clearInterval).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
