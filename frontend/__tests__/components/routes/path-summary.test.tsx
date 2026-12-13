import { fireEvent, render, screen } from "@testing-library/react-native";

import { PathSummary } from "@/components/routes/path-summary";
import { makeEmptyPath, makeReadyPath } from "@/test/fixtures";

describe("PathSummary", () => {
  it("shows the distance and duration of a ready path", async () => {
    await render(
      <PathSummary
        path={makeReadyPath({ distanceMeters: 2_400, durationSeconds: 1_800 })}
        stopCount={2}
        travelMode="WALKING"
      />,
    );

    expect(screen.getByText("2.4 km · 30 min")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · Walking")).toBeOnTheScreen();
  });

  it("shows a spinner while the server calculates the path", async () => {
    await render(
      <PathSummary
        path={makeEmptyPath("PENDING")}
        stopCount={3}
        travelMode="DRIVING"
      />,
    );

    expect(screen.getByText("Calculating the path…")).toBeOnTheScreen();
    expect(screen.getByText("3 stops · Driving")).toBeOnTheScreen();
  });

  it("shows a spinner while the app recalculates, even over a ready path", async () => {
    await render(
      <PathSummary
        path={makeReadyPath()}
        stopCount={2}
        travelMode="WALKING"
        isCalculating
      />,
    );

    expect(screen.getByText("Calculating the path…")).toBeOnTheScreen();
    expect(screen.queryByText("2.4 km · 30 min")).not.toBeOnTheScreen();
  });

  it.each([
    ["WALKING", "Try driving, or move a stop closer to a road"],
    ["DRIVING", "Move a stop closer to a road"],
  ] as const)("explains a missing %s path", async (travelMode, hint) => {
    await render(
      <PathSummary
        path={makeEmptyPath("NO_ROUTE")}
        stopCount={2}
        travelMode={travelMode}
      />,
    );

    expect(screen.getByText("No path between these stops")).toBeOnTheScreen();
    expect(screen.getByText(hint)).toBeOnTheScreen();
  });

  it("offers a retry when the path service is unavailable", async () => {
    const onRetry = jest.fn();
    await render(
      <PathSummary
        path={makeEmptyPath("UNAVAILABLE")}
        stopCount={2}
        travelMode="WALKING"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("Couldn't load the path")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Try again/ }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("offers no retry without a handler", async () => {
    await render(
      <PathSummary
        path={makeEmptyPath("UNAVAILABLE")}
        stopCount={2}
        travelMode="WALKING"
      />,
    );

    expect(screen.getByText("Couldn't load the path")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("invites adding places to an empty route", async () => {
    await render(
      <PathSummary path={makeEmptyPath()} stopCount={0} travelMode="WALKING" />,
    );

    expect(screen.getByText("No stops yet")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Add the places you want to visit. Everyone in the chat can add theirs.",
      ),
    ).toBeOnTheScreen();
  });

  it("asks for a second stop", async () => {
    await render(
      <PathSummary path={makeEmptyPath()} stopCount={1} travelMode="WALKING" />,
    );

    expect(screen.getByText("Add one more stop")).toBeOnTheScreen();
    expect(
      screen.getByText("Distance and time show up from 2 stops"),
    ).toBeOnTheScreen();
  });
});
