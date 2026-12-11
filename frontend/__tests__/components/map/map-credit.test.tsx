import { act, fireEvent, screen } from "@testing-library/react-native";
import { getAnimatedStyle } from "react-native-reanimated";
import { router } from "expo-router";

import { MapCredit } from "@/components/map/map-credit";
import { MAP_DATA_CREDIT } from "@/lib/map-credits";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const chip = () =>
  screen.getByRole("link", { name: `Map data ${MAP_DATA_CREDIT}` });
/** The animated view that slides the chip in and out. */
const slider = () => chip().parent!;
/** The outer view that decides whether the credit catches touches. */
const frame = () => slider().parent!;

describe("MapCredit", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows the map data credit and opens the licenses screen", async () => {
    await renderWithProviders(<MapCredit ready dismissed={false} />);

    expect(screen.getByText(MAP_DATA_CREDIT)).toBeOnTheScreen();
    expect(chip()).toHaveProp(
      "accessibilityHint",
      "Opens map data and licenses",
    );

    await fireEvent.press(chip());

    expect(router.push).toHaveBeenCalledWith("/map-data");
  });

  it("stays hidden until its width is measured, then slides in", async () => {
    await renderWithProviders(<MapCredit ready dismissed={false} />);
    expect(getAnimatedStyle(slider())).toMatchObject({ opacity: 0 });

    await fireEvent.layout(slider(), { width: 200, height: 14 });
    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    expect(getAnimatedStyle(slider())).toEqual({
      opacity: 1,
      transform: [{ translateX: -0 }],
    });
    expect(frame()).toHaveProp("pointerEvents", "box-none");
  });

  it("slides out and stops catching touches five seconds after the map is ready", async () => {
    await renderWithProviders(<MapCredit ready dismissed={false} />);
    await fireEvent.layout(slider(), { width: 200, height: 14 });

    await act(async () => {
      jest.advanceTimersByTime(4999);
    });
    expect(frame()).toHaveProp("pointerEvents", "box-none");

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(frame()).toHaveProp("pointerEvents", "none");
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    // Fully shifted left by its own width plus the gap next to the logo.
    expect(getAnimatedStyle(slider())).toEqual({
      opacity: 1,
      transform: [{ translateX: -206 }],
    });
  });

  it("does not start the timer before the map is ready", async () => {
    const view = await renderWithProviders(
      <MapCredit ready={false} dismissed={false} />,
    );
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(frame()).toHaveProp("pointerEvents", "box-none");

    await view.rerender(<MapCredit ready dismissed={false} />);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(frame()).toHaveProp("pointerEvents", "none");
  });

  it("hides right away when the user dismisses it", async () => {
    const view = await renderWithProviders(
      <MapCredit ready dismissed={false} />,
    );
    await fireEvent.layout(slider(), { width: 100, height: 14 });

    await view.rerender(<MapCredit ready dismissed />);
    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    expect(frame()).toHaveProp("pointerEvents", "none");
    expect(getAnimatedStyle(slider())).toMatchObject({
      transform: [{ translateX: -106 }],
    });
  });

  it("clears its timer when unmounted", async () => {
    const setTimeoutSpy = jest.spyOn(globalThis, "setTimeout");
    const clearTimeoutSpy = jest.spyOn(globalThis, "clearTimeout");
    const view = await renderWithProviders(
      <MapCredit ready dismissed={false} />,
    );
    const call = setTimeoutSpy.mock.calls.findIndex(
      ([, delay]) => delay === 5000,
    );
    const timer = setTimeoutSpy.mock.results[call].value;

    await view.unmount();

    expect(clearTimeoutSpy).toHaveBeenCalledWith(timer);
  });

  it("places the credit with the given style", async () => {
    await renderWithProviders(
      <MapCredit
        ready={false}
        dismissed={false}
        style={{ bottom: 10, left: 96 }}
      />,
    );

    expect(frame()).toHaveStyle({ bottom: 10, left: 96, paddingLeft: 6 });
  });
});
