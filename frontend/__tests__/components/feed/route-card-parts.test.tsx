import { screen, userEvent } from "@testing-library/react-native";

import {
  RouteCardFooter,
  RouteCardHeader,
} from "@/components/feed/route-card-parts";
import {
  FIXED_DATE,
  makeEmptyPath,
  makeFeedRoute,
  makeReadyPath,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { queryAllHosts } from "../ui/ui.helpers";

const COMPLETED = new Date(FIXED_DATE).getTime();
const FIVE_MINUTES_LATER = COMPLETED + 5 * 60 * 1000;

const anna = makeUser({
  id: 2,
  firstName: "Anna",
  lastName: "Nowak",
  avatarUrl: "https://cdn.shmap.test/anna.jpg",
});
const piotr = makeUser({ id: 3, firstName: "Piotr", lastName: "Zieliński" });
const me = makeUser({ id: 1, firstName: "Jan", lastName: "Kowalski" });

describe("RouteCardHeader", () => {
  it("shows the author with their photo and how long ago the route was finished", async () => {
    await renderWithProviders(
      <RouteCardHeader
        route={makeFeedRoute({ participants: [anna] })}
        now={FIVE_MINUTES_LATER}
      />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("5m ago")).toBeOnTheScreen();
    expect(queryAllHosts("ViewManagerAdapter_ExpoImage")[0]).toHaveProp(
      "source",
      [{ uri: "https://cdn.shmap.test/anna.jpg" }],
    );
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("lists the other participants, calling the viewer 'you'", async () => {
    await renderWithProviders(
      <RouteCardHeader
        route={makeFeedRoute({ participants: [anna, piotr, me] })}
        myId={1}
        now={FIVE_MINUTES_LATER}
      />,
    );

    expect(screen.getByText("with Piotr and you · 5m ago")).toBeOnTheScreen();
  });

  it("opens the author's profile when a handler is given", async () => {
    const onAuthorPress = jest.fn();
    await renderWithProviders(
      <RouteCardHeader
        route={makeFeedRoute({ participants: [anna, piotr] })}
        now={FIVE_MINUTES_LATER}
        onAuthorPress={onAuthorPress}
      />,
    );

    const header = screen.getByRole("button", {
      name: "Open Anna Nowak's profile",
    });
    expect(header).toHaveTextContent(/with Piotr · 5m ago/);
    await userEvent.setup().press(header);

    expect(onAuthorPress).toHaveBeenCalledTimes(1);
  });

  it("falls back to the placeholder avatar without participants", async () => {
    await renderWithProviders(
      <RouteCardHeader
        route={makeFeedRoute({ participants: [] })}
        now={FIVE_MINUTES_LATER}
      />,
    );

    expect(queryAllHosts("ViewManagerAdapter_ExpoImage")).toHaveLength(0);
    expect(queryAllHosts("RNSVGSvgViewAndroid")).toHaveLength(1);
    expect(screen.getByText("5m ago")).toBeOnTheScreen();
  });
});

describe("RouteCardFooter", () => {
  it("shows the route name, stop count and distance of a ready path", async () => {
    await renderWithProviders(
      <RouteCardFooter
        route={makeFeedRoute({
          name: "Old Town walk",
          path: makeReadyPath({ distanceMeters: 2_400 }),
        })}
      />,
    );

    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km")).toBeOnTheScreen();
  });

  it.each(["NONE", "PENDING", "NO_ROUTE", "UNAVAILABLE"] as const)(
    "leaves the distance out when the path is %s",
    async (status) => {
      await renderWithProviders(
        <RouteCardFooter
          route={makeFeedRoute({
            path: makeEmptyPath(status),
            stops: [{ latitude: 52.2, longitude: 21 }],
          })}
        />,
      );

      expect(screen.getByText("1 stop")).toBeOnTheScreen();
    },
  );
});
