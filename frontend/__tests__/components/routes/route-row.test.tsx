import { fireEvent, render, screen } from "@testing-library/react-native";

import { RouteRow } from "@/components/routes/route-row";
import { makeRouteSummary, makeUser } from "@/test/fixtures";

const NOW = new Date(2026, 0, 15, 12, 0).getTime();
const TODAY_09_30 = new Date(2026, 0, 15, 9, 30).toISOString();
const YESTERDAY = new Date(2026, 0, 14, 18, 0).toISOString();

describe("RouteRow", () => {
  it("shows a planned route's stops, distance, travel mode and last update", async () => {
    const onPress = jest.fn();
    await render(
      <RouteRow
        route={makeRouteSummary({
          name: "Old Town walk",
          stopCount: 2,
          distanceMeters: 2_400,
          travelMode: "WALKING",
          createdBy: makeUser({ firstName: "Anna" }),
          updatedAt: TODAY_09_30,
        })}
        now={NOW}
        onPress={onPress}
      />,
    );

    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km · Walking")).toBeOnTheScreen();
    expect(screen.getByText("Anna · updated 09:30")).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Old Town walk" }),
    );

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("leaves out an unknown distance", async () => {
    await render(
      <RouteRow
        route={makeRouteSummary({
          stopCount: 1,
          distanceMeters: null,
          travelMode: "DRIVING",
          updatedAt: YESTERDAY,
        })}
        now={NOW}
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByText("1 stop · Driving")).toBeOnTheScreen();
    expect(screen.getByText("Anna · updated yesterday")).toBeOnTheScreen();
  });

  it("shows when a finished route was done instead of the travel mode", async () => {
    await render(
      <RouteRow
        route={makeRouteSummary({
          stopCount: 3,
          distanceMeters: 640,
          finishedOn: "2026-01-10",
        })}
        now={NOW}
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByText("Done 10 Jan · 3 stops · 640 m")).toBeOnTheScreen();
    expect(screen.queryByText(/Walking/)).not.toBeOnTheScreen();
  });
});
