import React from "react";
import { Animated, Text } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { makeMutable } from "react-native-reanimated";
import type { CameraRef, MapRef } from "@maplibre/maplibre-react-native";

import { MapControls } from "@/components/map-controls";
import {
  cameraRefMethods,
  LocationManager,
  mapRefMethods,
  mockPosition,
} from "@/test/mocks/maplibre";
import { getAnimatedStyle, renderWithProviders } from "@/test/utils";

type Props = React.ComponentProps<typeof MapControls>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeProps(overrides: Partial<Props> = {}): Props {
  return {
    cameraRef: { current: cameraRefMethods as unknown as CameraRef },
    mapRef: { current: mapRefMethods as unknown as MapRef },
    bearing: new Animated.Value(0),
    onMyLocation: jest.fn(async () => {}),
    onCompass: jest.fn(),
    locationEnabled: true,
    ...overrides,
  };
}

const compass = () =>
  screen.getByRole("button", { name: "Reset compass to north" });
const myLocation = () =>
  screen.getByRole("button", { name: "Go to my location" });
const spinners = () =>
  screen.container.queryAll((node) => node.type === "ActivityIndicator");

describe("MapControls", () => {
  it("shows only the top control when location is off", async () => {
    await renderWithProviders(
      <MapControls
        {...makeProps({
          locationEnabled: false,
          topControl: <Text>Layers</Text>,
        })}
      />,
    );

    expect(screen.getByText("Layers")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Go to my location" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Reset compass to north" }),
    ).toBeNull();
    expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
    expect(LocationManager.addListener).not.toHaveBeenCalled();
  });

  it("shows a spinner until the first position arrives", async () => {
    const position = deferred<ReturnType<typeof mockPosition>>();
    LocationManager.getCurrentPosition.mockReturnValue(position.promise);
    await renderWithProviders(<MapControls {...makeProps()} />);

    expect(myLocation()).toBeDisabled();
    expect(spinners()).toHaveLength(1);

    await act(async () => position.resolve(mockPosition()));

    expect(myLocation()).toBeEnabled();
    expect(spinners()).toHaveLength(0);
  });

  it("stops the spinner even when no position is known", async () => {
    LocationManager.getCurrentPosition.mockResolvedValue(null);
    await renderWithProviders(<MapControls {...makeProps()} />);

    await waitFor(() => expect(myLocation()).toBeEnabled());
  });

  it("warns and stops the spinner when the first position fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("no fix");
    LocationManager.getCurrentPosition.mockRejectedValue(error);
    await renderWithProviders(<MapControls {...makeProps()} />);

    await waitFor(() => expect(myLocation()).toBeEnabled());
    expect(warn).toHaveBeenCalledWith("Failed to get initial position:", error);
  });

  it("stops the spinner when a location update arrives", async () => {
    LocationManager.getCurrentPosition.mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<MapControls {...makeProps()} />);
    const listener = LocationManager.addListener.mock.calls[0][0];

    await act(async () => listener(null));
    expect(myLocation()).toBeDisabled();

    await act(async () => listener(mockPosition()));
    expect(myLocation()).toBeEnabled();
  });

  it("removes its listener and ignores late results after unmount", async () => {
    const position = deferred<ReturnType<typeof mockPosition>>();
    LocationManager.getCurrentPosition.mockReturnValue(position.promise);
    const error = jest.spyOn(console, "error");
    const view = await renderWithProviders(<MapControls {...makeProps()} />);
    const listener = LocationManager.addListener.mock.calls[0][0];

    await view.unmount();
    expect(LocationManager.removeListener).toHaveBeenCalledWith(listener);

    await act(async () => {
      listener(mockPosition());
      position.resolve(mockPosition());
    });
    expect(error).not.toHaveBeenCalled();
  });

  it("turns the map back to north", async () => {
    const props = makeProps();
    await renderWithProviders(<MapControls {...props} />);

    await fireEvent.press(compass());

    expect(props.onCompass).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(cameraRefMethods.easeTo).toHaveBeenCalledWith({
        center: [21.0122, 52.2297],
        bearing: 0,
        duration: 400,
      }),
    );
  });

  it("only reports the compass press while the map is not mounted", async () => {
    const props = makeProps({
      cameraRef: { current: null },
      mapRef: { current: null },
    });
    await renderWithProviders(<MapControls {...props} />);

    await fireEvent.press(compass());

    expect(props.onCompass).toHaveBeenCalledTimes(1);
    expect(mapRefMethods.getCenter).not.toHaveBeenCalled();
    expect(cameraRefMethods.easeTo).not.toHaveBeenCalled();
  });

  it("rotates the compass icon with the map bearing", async () => {
    const bearing = new Animated.Value(90);
    await renderWithProviders(<MapControls {...makeProps({ bearing })} />);

    const icon = compass().children[0] as unknown as {
      props: { style: unknown };
    };
    expect(icon).toHaveStyle({ transform: [{ rotate: "-135deg" }] });
  });

  it("moves to the user's location with a spinner while it runs", async () => {
    const move = deferred<void>();
    const onMyLocation = jest.fn(() => move.promise);
    await renderWithProviders(<MapControls {...makeProps({ onMyLocation })} />);
    await waitFor(() => expect(myLocation()).toBeEnabled());

    // The press handler waits for onMyLocation, so do not wait for the press yet.
    const press = fireEvent.press(myLocation());

    await waitFor(() => expect(myLocation()).toBeDisabled());
    expect(onMyLocation).toHaveBeenCalledTimes(1);
    expect(spinners()).toHaveLength(1);
    await act(async () => move.resolve());
    await press;
    expect(myLocation()).toBeEnabled();
  });

  it("stays busy until the move ends, even when a location update arrives", async () => {
    const move = deferred<void>();
    const onMyLocation = jest.fn(() => move.promise);
    await renderWithProviders(<MapControls {...makeProps({ onMyLocation })} />);
    await waitFor(() => expect(myLocation()).toBeEnabled());
    const listener = LocationManager.addListener.mock.calls[0][0];

    const press = fireEvent.press(myLocation());
    await waitFor(() => expect(myLocation()).toBeDisabled());
    await act(async () => listener(mockPosition()));

    expect(myLocation()).toBeDisabled();
    expect(spinners()).toHaveLength(1);
    await act(async () => move.resolve());
    await press;
    expect(myLocation()).toBeEnabled();
  });

  it("stays busy until the move ends, even when the first position comes late", async () => {
    const position = deferred<ReturnType<typeof mockPosition>>();
    LocationManager.getCurrentPosition.mockReturnValue(position.promise);
    const move = deferred<void>();
    const onMyLocation = jest.fn(() => move.promise);
    await renderWithProviders(<MapControls {...makeProps({ onMyLocation })} />);
    const listener = LocationManager.addListener.mock.calls[0][0];
    await act(async () => listener(mockPosition()));

    const press = fireEvent.press(myLocation());
    await waitFor(() => expect(myLocation()).toBeDisabled());
    await act(async () => position.resolve(mockPosition()));

    expect(myLocation()).toBeDisabled();
    await act(async () => move.resolve());
    await press;
    expect(myLocation()).toBeEnabled();
  });

  it("warns when moving to the user's location fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("timeout");
    const onMyLocation = jest.fn(async () => {
      throw error;
    });
    await renderWithProviders(<MapControls {...makeProps({ onMyLocation })} />);
    await waitFor(() => expect(myLocation()).toBeEnabled());

    await fireEvent.press(myLocation());

    expect(warn).toHaveBeenCalledWith("Failed to get current position:", error);
    expect(myLocation()).toBeEnabled();
  });

  it("lifts above the bottom sheet by the animated offset", async () => {
    const offset = makeMutable(120);
    await renderWithProviders(
      <MapControls
        {...makeProps({
          animatedBottomOffset: offset,
          locationEnabled: false,
          topControl: <Text>Layers</Text>,
        })}
      />,
    );

    expect(getAnimatedStyle(screen.root!)).toEqual({
      bottom: 16,
      transform: [{ translateY: -120 }],
    });
  });

  it("stays at the bottom without an offset", async () => {
    await renderWithProviders(
      <MapControls
        {...makeProps({
          locationEnabled: false,
          topControl: <Text>Layers</Text>,
        })}
      />,
    );

    expect(getAnimatedStyle(screen.root!)).toEqual({
      bottom: 16,
      transform: [{ translateY: -0 }],
    });
  });
});
