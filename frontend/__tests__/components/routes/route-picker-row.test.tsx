import { fireEvent, render, screen } from "@testing-library/react-native";

import { RoutePickerRow } from "@/components/routes/route-picker-row";
import { makeRouteSummary } from "@/test/fixtures";
import { materialGlyph } from "./routes.helpers";

const route = makeRouteSummary({
  name: "Old Town walk",
  stopCount: 2,
  distanceMeters: 2_400,
});

function routeRow() {
  return screen.getByRole("button", { name: "Add to Old Town walk" });
}

describe("RoutePickerRow (route)", () => {
  it("shows the route's stops and distance and adds on press", async () => {
    const onPress = jest.fn();
    await render(
      <RoutePickerRow variant="route" route={route} onPress={onPress} />,
    );

    expect(routeRow()).toBeEnabled();
    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(screen.getByText("2 stops · 2.4 km")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("add"))).toBeOnTheScreen();
    expect(routeRow().props.className).not.toContain("opacity-50");

    await fireEvent.press(routeRow());

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("leaves out an unknown distance", async () => {
    await render(
      <RoutePickerRow
        variant="route"
        route={makeRouteSummary({
          name: "Old Town walk",
          stopCount: 1,
          distanceMeters: null,
        })}
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByText("1 stop")).toBeOnTheScreen();
  });

  it("shows a busy row while adding", async () => {
    await render(
      <RoutePickerRow
        variant="route"
        route={route}
        isAdding
        disabled
        onPress={jest.fn()}
      />,
    );

    expect(routeRow()).toBeBusy();
    expect(routeRow()).toBeDisabled();
    expect(screen.getByText("Adding…")).toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("add"))).not.toBeOnTheScreen();
    expect(routeRow().props.className).not.toContain("opacity-50");
  });

  it("dims and disables a full route", async () => {
    const onPress = jest.fn();
    await render(
      <RoutePickerRow
        variant="route"
        route={makeRouteSummary({ name: "Old Town walk", stopCount: 10 })}
        onPress={onPress}
      />,
    );

    expect(routeRow()).toBeDisabled();
    expect(screen.getByText("Full · 10 stops")).toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("add"))).not.toBeOnTheScreen();
    expect(routeRow().props.className).toContain("opacity-50");

    await fireEvent.press(routeRow());
    expect(onPress).not.toHaveBeenCalled();
  });

  it("dims a row disabled while another route is adding", async () => {
    await render(
      <RoutePickerRow
        variant="route"
        route={route}
        disabled
        onPress={jest.fn()}
      />,
    );

    expect(routeRow()).toBeDisabled();
    expect(routeRow().props.className).toContain("opacity-50");
  });

  it("is disabled without a handler", async () => {
    await render(<RoutePickerRow variant="route" route={route} />);

    expect(routeRow()).toBeDisabled();
  });
});

describe("RoutePickerRow (new)", () => {
  function newRow() {
    return screen.getByRole("button", { name: "New route with this place" });
  }

  it("starts a new route with the place", async () => {
    const onPress = jest.fn();
    await render(<RoutePickerRow variant="new" onPress={onPress} />);

    expect(newRow()).toBeEnabled();
    expect(screen.getByText("New route")).toBeOnTheScreen();
    expect(screen.getByText("Starts with this place")).toBeOnTheScreen();
    expect(newRow().props.className).not.toContain("opacity-50");

    await fireEvent.press(newRow());

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is dimmed and disabled when disabled", async () => {
    await render(<RoutePickerRow variant="new" disabled onPress={jest.fn()} />);

    expect(newRow()).toBeDisabled();
    expect(newRow().props.className).toContain("opacity-50");
  });

  it("is disabled without a handler", async () => {
    await render(<RoutePickerRow variant="new" />);

    expect(newRow()).toBeDisabled();
    expect(newRow().props.className).not.toContain("opacity-50");
  });
});
