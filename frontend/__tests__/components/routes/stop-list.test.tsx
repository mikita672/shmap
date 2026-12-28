import { fireEvent, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedRef } from "react-native-reanimated";
import type { SortableGridProps } from "react-native-sortables";

import { StopList, type StopListProps } from "@/components/routes/stop-list";
import type { RouteStopResponse } from "@/lib/types/api";
import { makePlace, makeRouteStop, makeUser } from "@/test/fixtures";

// Drag gestures cannot be driven in Jest, so the real Sortable.Grid is wrapped to record
// its props; the test then calls onDragEnd the way the library does after a drop.
const mockGridProps: { current: SortableGridProps<RouteStopResponse> | null } =
  {
    current: null,
  };
jest.mock("react-native-sortables", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual<typeof import("react-native-sortables")>(
    "react-native-sortables",
  );
  function RecordingGrid(props: SortableGridProps<RouteStopResponse>) {
    mockGridProps.current = props;
    const Grid = actual.default.Grid as React.ComponentType<
      SortableGridProps<RouteStopResponse>
    >;
    return React.createElement(Grid, props);
  }
  return {
    ...actual,
    __esModule: true,
    default: { ...actual.default, Grid: RecordingGrid },
  };
});

const stops = [
  makeRouteStop({
    id: 401,
    place: makePlace({
      name: "Palace of Culture",
      osmKey: "tourism",
      osmValue: "attraction",
    }),
    addedBy: makeUser({ id: 1, firstName: "Jan" }),
  }),
  makeRouteStop({
    id: 402,
    place: makePlace({ name: "Old Town", osmKey: null, osmValue: null }),
    addedBy: makeUser({ id: 2, firstName: "Anna" }),
  }),
  makeRouteStop({
    id: 403,
    place: makePlace({ name: "Barbican", osmKey: null, osmValue: null }),
    addedBy: null,
  }),
];

function Harness(props: Omit<StopListProps, "scrollableRef">) {
  const scrollableRef = useAnimatedRef<Animated.ScrollView>();
  return (
    <GestureHandlerRootView>
      <Animated.ScrollView ref={scrollableRef}>
        <StopList scrollableRef={scrollableRef} {...props} />
      </Animated.ScrollView>
    </GestureHandlerRootView>
  );
}

function connectorLines(stopName: string) {
  return screen
    .getByRole("button", { name: new RegExp(`: ${stopName}$`) })
    .queryAll(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.includes("w-0.5"),
    )
    .map((node) =>
      node.props.className.includes("top-0") ? "above" : "below",
    );
}

describe("StopList", () => {
  beforeEach(() => {
    mockGridProps.current = null;
  });

  it("lists the stops in order with who added them", async () => {
    await render(<Harness stops={stops} myId={1} canReorder={false} />);

    expect(
      screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Stop 2: Old Town" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Stop 3: Barbican" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Added by you · Attraction")).toBeOnTheScreen();
    expect(screen.getByText("Added by Anna")).toBeOnTheScreen();
    expect(connectorLines("Palace of Culture")).toEqual(["below"]);
    expect(connectorLines("Old Town")).toEqual(["above", "below"]);
    expect(connectorLines("Barbican")).toEqual(["above"]);
  });

  it("shows drag handles and enables sorting only when reordering is allowed", async () => {
    await render(<Harness stops={stops} canReorder />);

    expect(screen.getAllByLabelText("Drag to reorder")).toHaveLength(3);
    expect(mockGridProps.current).toMatchObject({
      columns: 1,
      customHandle: true,
      sortEnabled: true,
      hapticsEnabled: true,
    });
  });

  it("hides the drag handles when reordering is not allowed", async () => {
    await render(<Harness stops={stops} canReorder={false} />);

    expect(screen.queryByLabelText("Drag to reorder")).not.toBeOnTheScreen();
    expect(mockGridProps.current?.sortEnabled).toBe(false);
  });

  it("selects a pressed stop", async () => {
    const onSelectStop = jest.fn();
    await render(
      <Harness stops={stops} canReorder={false} onSelectStop={onSelectStop} />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Stop 2: Old Town" }),
    );

    expect(onSelectStop).toHaveBeenCalledWith(402);
  });

  it("makes the rows inert without a select handler", async () => {
    await render(<Harness stops={stops} canReorder={false} />);

    expect(
      screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
    ).toBeDisabled();
  });

  it("reports the new order after a stop is dropped elsewhere", async () => {
    const onReorder = jest.fn();
    await render(<Harness stops={stops} canReorder onReorder={onReorder} />);

    mockGridProps.current!.onDragEnd!({
      key: "403",
      fromIndex: 2,
      toIndex: 0,
      indexToKey: ["403", "401", "402"],
      keyToIndex: { 403: 0, 401: 1, 402: 2 },
      data: [stops[2], stops[0], stops[1]],
    });

    expect(onReorder).toHaveBeenCalledWith([403, 401, 402]);
  });

  it("ignores a drop in the same place", async () => {
    const onReorder = jest.fn();
    await render(<Harness stops={stops} canReorder onReorder={onReorder} />);

    mockGridProps.current!.onDragEnd!({
      key: "401",
      fromIndex: 0,
      toIndex: 0,
      indexToKey: ["401", "402", "403"],
      keyToIndex: { 401: 0, 402: 1, 403: 2 },
      data: stops,
    });

    expect(onReorder).not.toHaveBeenCalled();
  });

  it("tolerates a reorder without a handler", async () => {
    await render(<Harness stops={stops} canReorder />);

    expect(() =>
      mockGridProps.current!.onDragEnd!({
        key: "403",
        fromIndex: 2,
        toIndex: 0,
        indexToKey: ["403", "401", "402"],
        keyToIndex: { 403: 0, 401: 1, 402: 2 },
        data: [stops[2], stops[0], stops[1]],
      }),
    ).not.toThrow();
  });

  it("keys the grid items by stop id", async () => {
    await render(<Harness stops={stops} canReorder={false} />);

    expect(mockGridProps.current!.keyExtractor!(stops[1])).toBe("402");
  });
});
