import { fireEvent, screen } from "@testing-library/react-native";

import { RouteBar } from "@/components/chats/route-bar";
import { makeRouteSummary } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, materialGlyph } from "./chats.helpers";

describe("RouteBar", () => {
  it("shows the latest route with stops, distance and travel mode", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <RouteBar route={makeRouteSummary()} moreCount={0} onPress={onPress} />,
    );

    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km · Walking")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("chevron-right"))).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "All routes in this chat" }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Old Town walk" }),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("leaves the distance out while the route has no path", async () => {
    await renderWithProviders(
      <RouteBar
        route={makeRouteSummary({
          travelMode: "DRIVING",
          stopCount: 0,
          distanceMeters: null,
          durationSeconds: null,
        })}
        moreCount={0}
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByText("No stops · Driving")).toBeOnTheScreen();
  });

  it("counts the other planned routes and opens the list", async () => {
    const onPress = jest.fn();
    const onOpenList = jest.fn();
    await renderWithProviders(
      <RouteBar
        route={makeRouteSummary({ stopCount: 1, distanceMeters: 640 })}
        moreCount={2}
        onPress={onPress}
        onOpenList={onOpenList}
      />,
    );

    expect(screen.getByText("1 stop · 640 m · +2 more")).toBeOnTheScreen();
    const list = screen.getByRole("button", {
      name: "All routes in this chat",
    });
    expect(list).toBeEnabled();
    expect(hostsWithClass("opacity-50")).toHaveLength(0);

    await fireEvent.press(list);
    expect(onOpenList).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("dims the list button without a list handler", async () => {
    await renderWithProviders(
      <RouteBar route={makeRouteSummary()} moreCount={1} onPress={jest.fn()} />,
    );

    expect(
      screen.getByRole("button", { name: "All routes in this chat" }),
    ).toBeDisabled();
    expect(hostsWithClass("opacity-50")).toHaveLength(1);
  });
});
