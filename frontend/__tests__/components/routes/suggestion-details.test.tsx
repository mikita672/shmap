import { fireEvent, render, screen } from "@testing-library/react-native";

import { SuggestionDetails } from "@/components/routes/suggestion-details";
import { makePlace } from "@/test/fixtures";
import { makeSuggestion } from "./routes.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const suggestion = makeSuggestion({
  category: "VIEWPOINTS",
  reason: "Great view over the river",
  place: makePlace({
    name: "Old Town viewpoint",
    address: "Brzozowa 1, Warszawa",
    latitude: 52.25,
    longitude: 21.0125,
  }),
});

describe("SuggestionDetails", () => {
  it("shows the place, its category, address and why AI picked it", async () => {
    await render(
      <SuggestionDetails suggestion={suggestion} onClose={jest.fn()} />,
    );

    expect(screen.getByText("Old Town viewpoint")).toBeOnTheScreen();
    expect(screen.getByLabelText("Viewpoints")).toBeOnTheScreen();
    expect(screen.getByText("Brzozowa 1, Warszawa")).toBeOnTheScreen();
    expect(screen.getByText("52.25000, 21.01250")).toBeOnTheScreen();
    expect(screen.getByText("Why AI picked it")).toBeOnTheScreen();
    expect(screen.getByText("Great view over the river")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Add to route/ }),
    ).not.toBeOnTheScreen();
  });

  it("goes back to the list", async () => {
    const onClose = jest.fn();
    await render(
      <SuggestionDetails suggestion={suggestion} onClose={onClose} />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Back to suggestions" }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("adds the place to the route", async () => {
    const onAdd = jest.fn();
    await render(
      <SuggestionDetails
        suggestion={suggestion}
        onClose={jest.fn()}
        onAdd={onAdd}
      />,
    );

    await fireEvent.press(screen.getByRole("button", { name: /Add to route/ }));

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("disables adding while a place is being added", async () => {
    await render(
      <SuggestionDetails
        suggestion={suggestion}
        onClose={jest.fn()}
        onAdd={jest.fn()}
        isAdding
      />,
    );

    expect(screen.getByRole("button", { name: /Adding…/ })).toBeDisabled();
  });

  it("explains that a full route takes no more places", async () => {
    await render(
      <SuggestionDetails
        suggestion={suggestion}
        onClose={jest.fn()}
        onAdd={jest.fn()}
        isFull
      />,
    );

    expect(
      screen.getByRole("button", { name: "Route is full · 10 stops" }),
    ).toBeDisabled();
  });
});
