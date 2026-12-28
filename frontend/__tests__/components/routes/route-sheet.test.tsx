import { fireEvent, screen } from "@testing-library/react-native";
import { Dimensions, Text } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import type { BottomSheetProps } from "@gorhom/bottom-sheet";

import {
  RouteSheet,
  type RouteSheetProps,
} from "@/components/routes/route-sheet";
import { getMe } from "@/lib/api/users";
import type { RouteResponse } from "@/lib/types/api";
import {
  axiosResponse,
  makeEmptyPath,
  makePlace,
  makeProfile,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { makeCompletion } from "./routes.helpers";

jest.mock("@/lib/api/users");
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

// The library's mock renders only the children. This one also renders the custom handle
// and background the sheet passes in, and records the sheet's props.
const mockSheetProps: { current: BottomSheetProps | null } = { current: null };
jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual("@gorhom/bottom-sheet/mock");
  function BottomSheet(props: BottomSheetProps) {
    mockSheetProps.current = props;
    const Handle = props.handleComponent as React.ComponentType<object>;
    const Background = props.backgroundComponent as React.ComponentType<{
      style: object;
    }>;
    return React.createElement(
      React.Fragment,
      null,
      React.createElement(Background, { style: { opacity: 1 } }),
      React.createElement(Handle),
      props.children,
    );
  }
  return { ...actual, __esModule: true, default: BottomSheet };
});

const me = makeProfile({ id: 1 });
const { height } = Dimensions.get("window");

const stops = [
  makeRouteStop({
    id: 401,
    place: makePlace({ name: "Palace of Culture" }),
    addedBy: makeUser({ id: 1, firstName: "Jan" }),
  }),
  makeRouteStop({
    id: 402,
    place: makePlace({ name: "Old Town", osmKey: null, osmValue: null }),
    addedBy: makeUser({ id: 2, firstName: "Anna", lastName: "Nowak" }),
  }),
];

function tenStops() {
  return Array.from({ length: 10 }, (_, index) =>
    makeRouteStop({
      id: 500 + index,
      place: makePlace({ name: `Stop ${index}` }),
    }),
  );
}

function Harness(props: Omit<RouteSheetProps, "animatedPosition">) {
  const animatedPosition = useSharedValue(0);
  return <RouteSheet animatedPosition={animatedPosition} {...props} />;
}

async function renderSheet(
  route: RouteResponse,
  props: Omit<RouteSheetProps, "animatedPosition" | "route"> = {},
) {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(["users", "me"], me);
  return renderWithProviders(<Harness route={route} {...props} />, {
    queryClient,
    gestureRoot: true,
  });
}

describe("RouteSheet", () => {
  beforeEach(() => {
    mockSheetProps.current = null;
  });

  it("opens on the content-sized snap point, up to 60% of the screen", async () => {
    await renderSheet(makeRoute());

    expect(mockSheetProps.current).toMatchObject({
      index: 1,
      snapPoints: [108],
      enableDynamicSizing: true,
      maxDynamicContentSize: height * 0.6,
    });
    expect(mockSheetProps.current?.animatedPosition).toBeDefined();
  });

  it("draws its own grab handle and rounded background", async () => {
    await renderSheet(makeRoute());

    const handle = screen.container.queryAll(
      (node) =>
        node.props.className === "h-1 w-10 rounded-sm bg-on-surface-muted/30",
    );
    const background = screen.container.queryAll(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.startsWith("rounded-t-3xl"),
    );
    expect(handle).toHaveLength(1);
    expect(background).toHaveLength(1);
    expect(background[0].props.pointerEvents).toBe("none");
    expect(background[0]).toHaveStyle({ opacity: 1 });
  });

  it("shows an empty route without stop list or map apps button", async () => {
    await renderSheet(makeRoute({ stops: [], path: makeEmptyPath() }), {
      onOpenInMaps: jest.fn(),
    });

    expect(screen.getByText("No stops yet")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /^Stop / }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Open in maps/ }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Add place/ }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Suggestions/ }),
    ).not.toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Walking" })).toBeDisabled();
  });

  it("shows the path, the stops and the actions of a route being planned", async () => {
    const onAddPlace = jest.fn();
    const onOpenSuggestions = jest.fn();
    const onOpenInMaps = jest.fn();
    const onTravelModeChange = jest.fn();
    await renderSheet(makeRoute({ stops, path: makeReadyPath() }), {
      onAddPlace,
      onOpenSuggestions,
      suggestionCount: 3,
      onOpenInMaps,
      onTravelModeChange,
      notice: <Text>Read-only notice</Text>,
    });

    expect(screen.getByText("2.4 km · 30 min")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
    ).toBeOnTheScreen();
    expect(await screen.findByText(/Added by you/)).toBeOnTheScreen();
    expect(screen.getByText("Read-only notice")).toBeOnTheScreen();
    expect(screen.getByText("Suggestions · 3")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Add place/ }));
    await fireEvent.press(screen.getByRole("button", { name: /Suggestions/ }));
    await fireEvent.press(screen.getByRole("button", { name: /Open in maps/ }));
    await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));

    expect(onAddPlace).toHaveBeenCalledTimes(1);
    expect(onOpenSuggestions).toHaveBeenCalledTimes(1);
    expect(onOpenInMaps).toHaveBeenCalledTimes(1);
    expect(onTravelModeChange).toHaveBeenCalledWith("DRIVING");
  });

  it("hides the map apps button when the route cannot be opened in one", async () => {
    await renderSheet(makeRoute({ stops }));

    expect(
      screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Open in maps/ }),
    ).not.toBeOnTheScreen();
  });

  it("shows only the add button when suggestions are not offered", async () => {
    await renderSheet(makeRoute({ stops }), { onAddPlace: jest.fn() });

    expect(screen.getByRole("button", { name: /Add place/ })).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: /Suggestions/ }),
    ).not.toBeOnTheScreen();
  });

  it("shows only the suggestions button when places cannot be added", async () => {
    await renderSheet(makeRoute({ stops }), { onOpenSuggestions: jest.fn() });

    expect(
      screen.getByRole("button", { name: /Suggestions/ }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Add place/ }),
    ).not.toBeOnTheScreen();
  });

  it("tells that a full route takes no more places", async () => {
    await renderSheet(makeRoute({ stops: tenStops() }), {
      onAddPlace: jest.fn(),
    });

    expect(
      screen.getByRole("button", { name: "Route is full · 10 stops" }),
    ).toBeDisabled();
  });

  it("retries a path that could not be loaded", async () => {
    const onRetryPath = jest.fn();
    await renderSheet(
      makeRoute({ stops, path: makeEmptyPath("UNAVAILABLE") }),
      {
        onRetryPath,
      },
    );

    await fireEvent.press(screen.getByRole("button", { name: /Try again/ }));

    expect(onRetryPath).toHaveBeenCalledTimes(1);
  });

  it("lets editors reorder the stops", async () => {
    await renderSheet(makeRoute({ stops, canEdit: true }), {
      onReorderStops: jest.fn(),
    });

    expect(screen.getAllByLabelText("Drag to reorder")).toHaveLength(2);
  });

  it.each([
    ["a viewer", false, jest.fn()],
    ["an editor without a reorder handler", true, undefined],
  ])("offers no reordering to %s", async (_label, canEdit, onReorderStops) => {
    await renderSheet(makeRoute({ stops, canEdit }), { onReorderStops });

    expect(screen.queryByLabelText("Drag to reorder")).not.toBeOnTheScreen();
  });

  it("shows the next stop above the finished card, only in the route view", async () => {
    const route = makeRoute({ stops, completion: makeCompletion() });
    const nextStopCard = <Text testID="next">Next stop</Text>;
    const { rerender } = await renderSheet(route, { nextStopCard });

    const cards = screen.getAllByTestId(/^(next|route-done-card)$/);
    expect(cards.map(({ props }) => props.testID)).toEqual([
      "next",
      "route-done-card",
    ]);

    await rerender(
      <Harness
        route={route}
        nextStopCard={nextStopCard}
        selectedStopId={401}
      />,
    );
    expect(screen.queryByTestId("next")).not.toBeOnTheScreen();
  });

  it("shows the finished card, editable by editors", async () => {
    const onEditCompletion = jest.fn();
    await renderSheet(
      makeRoute({ stops, canEdit: true, completion: makeCompletion() }),
      { onEditCompletion },
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Edit finished route details" }),
    );

    expect(onEditCompletion).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Done · 14 Jan 2026")).toBeOnTheScreen();
  });

  it("shows a read-only finished card to viewers", async () => {
    await renderSheet(
      makeRoute({ stops, canEdit: false, completion: makeCompletion() }),
      { onEditCompletion: jest.fn() },
    );

    expect(screen.getByText("Done · 14 Jan 2026")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Edit finished route details" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the selected stop with a remove action", async () => {
    const onSelectStop = jest.fn();
    const onRemoveStop = jest.fn();
    await renderSheet(makeRoute({ stops }), {
      selectedStopId: 402,
      onSelectStop,
      onRemoveStop,
    });

    expect(screen.getByText("Added by Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("2")).toBeOnTheScreen();
    expect(screen.queryByText("No stops yet")).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /^Stop / }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Remove/ }));
    expect(onRemoveStop).toHaveBeenCalledWith(402);

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );
    expect(onSelectStop).toHaveBeenCalledWith(null);
  });

  it("shows the selected stop without remove action to viewers", async () => {
    await renderSheet(makeRoute({ stops }), { selectedStopId: 401 });

    expect(
      screen.queryByRole("button", { name: /Remove/ }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Navigate/ }),
    ).not.toBeOnTheScreen();
    // Closing without a select handler is a no-op.
    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );
    expect(screen.getByText("Palace of Culture")).toBeOnTheScreen();
  });

  it("navigates to the selected stop", async () => {
    const onNavigateToStop = jest.fn();
    await renderSheet(makeRoute({ stops }), {
      selectedStopId: 402,
      onNavigateToStop,
    });

    await fireEvent.press(screen.getByRole("button", { name: /Navigate/ }));

    expect(onNavigateToStop).toHaveBeenCalledWith(stops[1]);
  });

  it("falls back to the route view for a stop that is gone", async () => {
    await renderSheet(makeRoute({ stops }), { selectedStopId: 999 });

    expect(
      screen.getByRole("button", { name: "Stop 1: Palace of Culture" }),
    ).toBeOnTheScreen();
  });

  it("shows the suggestions view instead of everything else", async () => {
    await renderSheet(makeRoute({ stops }), {
      selectedStopId: 401,
      suggestionsView: <Text>Suggestions view</Text>,
    });

    expect(screen.getByText("Suggestions view")).toBeOnTheScreen();
    expect(screen.queryByText("Palace of Culture")).not.toBeOnTheScreen();
    expect(screen.queryByRole("tab")).not.toBeOnTheScreen();
  });
});
