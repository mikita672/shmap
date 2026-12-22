import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { StopDetails } from "@/components/routes/stop-details";
import { makePlace, makeRouteStop, makeUser } from "@/test/fixtures";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const NOW = new Date(2026, 0, 15, 12, 0).getTime();

const stop = makeRouteStop({
  place: makePlace({
    name: "Palace of Culture",
    address: "plac Defilad 1, Warszawa",
    osmKey: "tourism",
    osmValue: "attraction",
  }),
  addedBy: makeUser({ firstName: "Anna", lastName: "Nowak" }),
  addedAt: new Date(2026, 0, 15, 9, 30).toISOString(),
});

describe("StopDetails", () => {
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(NOW);
  });

  it("shows the numbered place, its address and who added it when", async () => {
    await render(<StopDetails stop={stop} number={4} onClose={jest.fn()} />);

    expect(screen.getByText("Palace of Culture")).toBeOnTheScreen();
    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(screen.getByText("Attraction")).toBeOnTheScreen();
    expect(screen.getByText("plac Defilad 1, Warszawa")).toBeOnTheScreen();
    expect(screen.getByText("Added by Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("Today, 09:30")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Copy place info" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Share place" }),
    ).toBeOnTheScreen();
  });

  it("closes the details", async () => {
    const onClose = jest.fn();
    await render(<StopDetails stop={stop} number={1} onClose={onClose} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("navigates to the stop", async () => {
    const onNavigate = jest.fn();
    await render(
      <StopDetails
        stop={stop}
        number={1}
        onClose={jest.fn()}
        onNavigate={onNavigate}
      />,
    );

    await fireEvent.press(screen.getByRole("button", { name: /Navigate/ }));

    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("has no navigate button when no app can open the stop", async () => {
    await render(<StopDetails stop={stop} number={1} onClose={jest.fn()} />);

    expect(
      screen.queryByRole("button", { name: /Navigate/ }),
    ).not.toBeOnTheScreen();
  });

  it("shows the remove action next to copy and share", async () => {
    await render(
      <StopDetails
        stop={stop}
        number={1}
        onClose={jest.fn()}
        removeAction={<Text>Remove</Text>}
      />,
    );

    expect(screen.getByText("Remove")).toBeOnTheScreen();
  });

  it("leaves out the author of a stop whose author is gone", async () => {
    await render(
      <StopDetails
        stop={{ ...stop, addedBy: null }}
        number={1}
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByText(/Added by/)).not.toBeOnTheScreen();
    expect(screen.queryByText("Today, 09:30")).not.toBeOnTheScreen();
  });
});
