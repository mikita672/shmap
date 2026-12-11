import { fireEvent, screen } from "@testing-library/react-native";

import {
  RouteMessageCard,
  type RouteMessageCardProps,
} from "@/components/chats/route-message-card";
import {
  FIXED_DATE,
  makePlace,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, ioniconGlyph, materialGlyph } from "./chats.helpers";

const base = {
  name: "Old Town walk",
  text: null,
  time: "10:00",
  isMine: false,
};

const routeWithStops = makeRoute({
  name: "Old Town walk (renamed)",
  path: makeReadyPath(),
  stops: [
    makeRouteStop({ id: 401 }),
    makeRouteStop({
      id: 402,
      place: makePlace({ latitude: 52.2297, longitude: 21.0122 }),
    }),
  ],
});

async function renderCard(
  props: Partial<RouteMessageCardProps> & Pick<RouteMessageCardProps, "state">,
) {
  await renderWithProviders(
    <RouteMessageCard {...base} {...(props as RouteMessageCardProps)} />,
  );
}

describe("RouteMessageCard", () => {
  it("shows an active route with its map, current name and stats", async () => {
    await renderCard({ state: "active", route: routeWithStops });

    expect(await screen.findByLabelText("Route map preview")).toBeOnTheScreen();
    expect(screen.getByText("Shared route")).toBeOnTheScreen();
    expect(screen.getByText("Old Town walk (renamed)")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-in-foreground"),
    );
    expect(screen.getByText("2 stops · 2.4 km · Walking")).toBeOnTheScreen();
    expect(screen.getByText("Open route")).toBeOnTheScreen();
    expect(screen.getByText("10:00")).toBeOnTheScreen();
    expect(screen.queryByText("Done")).not.toBeOnTheScreen();
  });

  it("leaves the distance out while the path is not ready", async () => {
    await renderCard({
      state: "active",
      route: makeRoute({ travelMode: "DRIVING", stops: [makeRouteStop()] }),
    });

    expect(await screen.findByText("1 stop · Driving")).toBeOnTheScreen();
  });

  it("shows a route without stops without a map", async () => {
    await renderCard({ state: "active", route: makeRoute() });

    expect(screen.getByText("No stops yet · Walking")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Route map preview")).not.toBeOnTheScreen();
    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
  });

  it.each([
    [false, "bg-bubble-in-foreground", "text-bubble-in"],
    [true, "bg-bubble-out-foreground", "text-bubble-out"],
  ])(
    "marks a finished route as done (isMine=%p)",
    async (isMine, chipFill, chipInk) => {
      await renderCard({
        isMine,
        state: "active",
        route: makeRoute({
          completion: {
            finishedOn: "2026-01-14",
            completedAt: FIXED_DATE,
            visibility: "FRIENDS",
            effectiveVisibility: "FRIENDS",
            participants: [],
          },
        }),
      });

      const done = screen.getByText("Done");
      expect(done).toHaveProp("className", expect.stringContaining(chipInk));
      expect(screen.getByText(materialGlyph("check-circle"))).toBeOnTheScreen();
      expect(hostsWithClass(chipFill)).toHaveLength(1);
    },
  );

  it("shows a loading placeholder with the name from the message", async () => {
    await renderCard({ state: "loading" });

    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("Shared route")).toBeOnTheScreen();
    expect(screen.getByText("Open route")).toBeOnTheScreen();
    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText(/stops?/)).not.toBeOnTheScreen();
  });

  it("shows a map icon placeholder when the route failed to load", async () => {
    await renderCard({ state: "error" });

    expect(screen.getByText(ioniconGlyph("map-outline"))).toBeOnTheScreen();
    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
  });

  it("shows a deleted route without map or open action", async () => {
    await renderCard({ state: "deleted", isMine: true, text: "Let's go" });

    expect(screen.getByText("Route deleted")).toBeOnTheScreen();
    expect(screen.getByText("This route was deleted")).toBeOnTheScreen();
    expect(screen.getByText("Old Town walk")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-out-muted"),
    );
    expect(screen.getByText("Let's go")).toBeOnTheScreen();
    expect(screen.queryByText("Open route")).not.toBeOnTheScreen();
    expect(screen.queryByText("Shared route")).not.toBeOnTheScreen();
    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
  });

  it("links the sender name to their profile", async () => {
    const onSenderPress = jest.fn();
    await renderCard({
      state: "loading",
      senderName: "Anna Nowak",
      onSenderPress,
    });

    const sender = screen.getByRole("button", { name: "Anna Nowak" });
    expect(screen.getByHintText("Opens their profile")).toBe(sender);
    await fireEvent.press(sender);
    expect(onSenderPress).toHaveBeenCalledTimes(1);
  });

  it("shows the sender name as plain text without a handler", async () => {
    await renderCard({ state: "loading", senderName: "Anna Nowak" });

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });
});
