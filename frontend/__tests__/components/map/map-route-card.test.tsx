import { fireEvent, screen } from "@testing-library/react-native";

import { MapRouteCard } from "@/components/map/map-route-card";
import { FIXED_DATE, makeFeedRoute, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

const NOW = new Date(FIXED_DATE).getTime() + 2 * 60 * 60 * 1000;

describe("MapRouteCard", () => {
  it("shows who walked the route, when, its name, stops and distance", async () => {
    const route = makeFeedRoute({
      name: "Vistula boulevards",
      participants: [
        makeUser({ id: 2, firstName: "Anna", lastName: "Nowak" }),
        makeUser({ id: 1, firstName: "Jan" }),
      ],
    });

    await renderWithProviders(
      <MapRouteCard
        route={route}
        myId={1}
        now={NOW}
        onPress={jest.fn()}
        onAuthorPress={jest.fn()}
      />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("with you · 2h ago")).toBeOnTheScreen();
    expect(screen.getByText("Vistula boulevards")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km")).toBeOnTheScreen();
  });

  it("opens the route when the name area is tapped", async () => {
    const onPress = jest.fn();
    const onAuthorPress = jest.fn();
    await renderWithProviders(
      <MapRouteCard
        route={makeFeedRoute({ name: "Old Town walk" })}
        now={NOW}
        onPress={onPress}
        onAuthorPress={onAuthorPress}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Old Town walk" }),
    );

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onAuthorPress).not.toHaveBeenCalled();
  });

  it("opens the author's profile when the header is tapped", async () => {
    const onPress = jest.fn();
    const onAuthorPress = jest.fn();
    await renderWithProviders(
      <MapRouteCard
        route={makeFeedRoute()}
        now={NOW}
        onPress={onPress}
        onAuthorPress={onAuthorPress}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Open Anna Nowak's profile" }),
    );

    expect(onAuthorPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });
});
