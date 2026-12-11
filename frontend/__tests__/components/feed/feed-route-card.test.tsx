import { StaticMapImageManager } from "@maplibre/maplibre-react-native";
import { cleanup, screen, userEvent } from "@testing-library/react-native";
import type { QueryClient } from "@tanstack/react-query";

import { FeedRouteCard } from "@/components/feed/feed-route-card";
import { FIXED_DATE, makeFeedRoute, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

const NOW = new Date(FIXED_DATE).getTime() + 2 * 60 * 60 * 1000;
const route = makeFeedRoute({
  id: 300,
  name: "Old Town walk",
  participants: [makeUser({ firstName: "Anna", lastName: "Nowak" })],
});

describe("FeedRouteCard", () => {
  // useStaticRouteMap sets its own 30-minute gcTime, so an unmounted map query would keep a
  // timer alive and hold Jest open. Unmount first, then drop the cache (and its timers).
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = createTestQueryClient();
  });

  afterEach(async () => {
    await cleanup();
    queryClient.clear();
  });

  it("shows the header, a static map of the route and the footer", async () => {
    await renderWithProviders(
      <FeedRouteCard
        route={route}
        now={NOW}
        mapWidth={320}
        onPress={jest.fn()}
      />,
      { queryClient },
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("2h ago")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km")).toBeOnTheScreen();
    expect(await screen.findByLabelText("Route map preview")).toHaveStyle({
      width: 320,
      height: 220,
    });
    expect(StaticMapImageManager.createImage).toHaveBeenCalledWith(
      expect.objectContaining({ width: 320, height: 220 }),
    );
  });

  it("opens the route from the map and footer", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <FeedRouteCard
        route={route}
        now={NOW}
        mapWidth={320}
        onPress={onPress}
      />,
      { queryClient },
    );
    await screen.findByLabelText("Route map preview");

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Open route Old Town walk" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("opens the author's profile from the header only when a handler is given", async () => {
    const onAuthorPress = jest.fn();
    const onPress = jest.fn();
    const view = await renderWithProviders(
      <FeedRouteCard
        route={route}
        now={NOW}
        mapWidth={320}
        onPress={onPress}
      />,
      { queryClient },
    );
    await screen.findByLabelText("Route map preview");
    expect(
      screen.queryByRole("button", { name: /profile/ }),
    ).not.toBeOnTheScreen();

    await view.rerender(
      <FeedRouteCard
        route={route}
        myId={1}
        now={NOW}
        mapWidth={320}
        onPress={onPress}
        onAuthorPress={onAuthorPress}
      />,
    );
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Open Anna Nowak's profile" }));

    expect(onAuthorPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });
});
