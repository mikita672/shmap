import React from "react";
import { Text } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Gesture, State } from "react-native-gesture-handler";
import {
  createGestureController,
  fireGestureHandler,
} from "react-native-gesture-handler/jest-utils";
import { makeMutable, type SharedValue } from "react-native-reanimated";
import type { TestInstance } from "test-renderer";

import { PlaceDetailsSheet } from "@/components/place-details-sheet";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { getAnimatedStyle, renderWithProviders } from "@/test/utils";

type Props = React.ComponentProps<typeof PlaceDetailsSheet>;

const place: PlaceDetails = {
  id: "N1",
  name: "Cafe Nowy Swiat",
  displayName: "Nowy Swiat 1, Warszawa",
  category: "Café",
  osmKey: "amenity",
  osmValue: "cafe",
  street: "Nowy Świat",
  housenumber: "1",
  latitude: 52.2319,
  longitude: 21.0067,
};

function makeProps(overrides: Partial<Props> = {}): Props {
  return {
    visible: true,
    place,
    isLoading: false,
    isError: false,
    onClose: jest.fn(),
    onRetry: jest.fn(),
    ...overrides,
  };
}

const renderSheet = (ui: React.ReactElement) =>
  renderWithProviders(ui, { gestureRoot: true });

/** The animated sheet: it measures its own height and slides by translateY. */
const sheet = () => screen.root!.children[0] as TestInstance;
const translateY = () =>
  (getAnimatedStyle(sheet()).transform as { translateY: number }[])[0]
    .translateY;

async function settle(ms = 2000) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** The layout event reaches the sheet a frame after the render. */
async function measure(height: number) {
  await settle(16);
  await fireEvent.layout(sheet(), { width: 320, height });
}

describe("PlaceDetailsSheet content", () => {
  it("shows the place with the default Copy and Share actions", async () => {
    const props = makeProps({ renderPrimaryAction: () => <Text>Send</Text> });
    await renderSheet(<PlaceDetailsSheet {...props} />);

    expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
    expect(screen.getByText("Café")).toBeOnTheScreen();
    expect(screen.getByText("Nowy Świat 1")).toBeOnTheScreen();
    expect(screen.getByText("Send")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Copy place info" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Share place" }),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("renders custom actions instead of the defaults", async () => {
    const renderActions = jest.fn((p: PlaceDetails) => (
      <Text>{`Add ${p.name}`}</Text>
    ));
    await renderSheet(<PlaceDetailsSheet {...makeProps({ renderActions })} />);

    expect(screen.getByText("Add Cafe Nowy Swiat")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Copy place info" }),
    ).toBeNull();
  });

  it("shows a skeleton without text while the first place loads", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps({ place: null, isLoading: true })} />,
    );

    expect(screen.queryByText(/.+/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps showing the place while it refreshes", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps({ isLoading: true })} />,
    );

    expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
  });

  it("shows an error with a Retry button", async () => {
    const props = makeProps({ place: null, isError: true });
    await renderSheet(<PlaceDetailsSheet {...props} />);

    expect(
      screen.getByText(/Could not load place details\./),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("can be closed when it shows an error", async () => {
    const props = makeProps({ place: null, isError: true });
    await renderSheet(<PlaceDetailsSheet {...props} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss place details" }),
    );

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onRetry).not.toHaveBeenCalled();
  });

  it("is empty when there is nothing to show", async () => {
    await renderSheet(<PlaceDetailsSheet {...makeProps({ place: null })} />);

    expect(screen.queryByText(/.+/)).toBeNull();
  });
});

describe("PlaceDetailsSheet position", () => {
  let offset: SharedValue<number>;
  let panSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    offset = makeMutable(0);
    panSpy = jest.spyOn(Gesture, "Pan");
  });

  /** The pan gesture from the latest render. */
  const pan = () => panSpy.mock.results[panSpy.mock.results.length - 1].value;

  function drag(translationY: number, velocityY: number) {
    fireGestureHandler(pan(), [
      { state: State.BEGAN, translationY: 0 },
      // The first ACTIVE event starts the gesture, the next ones are updates.
      { state: State.ACTIVE, translationY: 0 },
      { state: State.ACTIVE, translationY },
      { state: State.END, translationY, velocityY },
    ]);
  }

  it("starts off screen before it is measured", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );

    expect(translateY()).toBe(1000);
  });

  it("opens minimized, showing its top 140 px", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    expect(translateY()).toBeCloseTo(260, 0);
    expect(offset.value).toBeCloseTo(140, 0);
  });

  it("opens fully when asked to", async () => {
    await renderSheet(
      <PlaceDetailsSheet
        {...makeProps({ opensExpanded: true })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(400);
    await settle();

    expect(translateY()).toBeCloseTo(0, 0);
    expect(offset.value).toBeCloseTo(400, 0);
  });

  it("stays hidden when measured while closed, then slides in when shown", async () => {
    const view = await renderSheet(
      <PlaceDetailsSheet
        {...makeProps({ visible: false })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(400);
    await settle();
    expect(translateY()).toBe(400);
    expect(offset.value).toBe(0);

    await view.rerender(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await settle();
    expect(offset.value).toBeCloseTo(140, 0);

    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ opensExpanded: true })}
        animatedBottomOffset={offset}
      />,
    );
    await settle();
    expect(offset.value).toBeCloseTo(400, 0);
  });

  it("slides out by its height when closed", async () => {
    const view = await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ visible: false })}
        animatedBottomOffset={offset}
      />,
    );
    await settle();

    expect(translateY()).toBe(400);
    expect(offset.value).toBe(0);
  });

  it("slides out of the default distance when closed before it was measured", async () => {
    const view = await renderSheet(<PlaceDetailsSheet {...makeProps()} />);

    await view.rerender(
      <PlaceDetailsSheet {...makeProps({ visible: false })} />,
    );
    await settle();

    expect(translateY()).toBe(1000);
  });

  it("stays minimized when its content grows", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    await measure(500);
    await settle();

    expect(translateY()).toBeCloseTo(360, 0);
    expect(offset.value).toBeCloseTo(140, 0);
  });

  it("stays expanded when its content grows after the user expanded it", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();
    drag(-300, -500);
    await settle();
    expect(translateY()).toBeCloseTo(0, 0);

    await measure(500);
    await settle();

    expect(translateY()).toBeCloseTo(0, 0);
    expect(offset.value).toBeCloseTo(500, 0);
  });

  it("stays fully open when its content grows and it opened expanded", async () => {
    await renderSheet(
      <PlaceDetailsSheet
        {...makeProps({ opensExpanded: true })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(400);
    await settle();
    await measure(500);
    await settle();

    expect(offset.value).toBeCloseTo(500, 0);
  });

  it("stays minimized when its content grows after the user dragged it down", async () => {
    await renderSheet(
      <PlaceDetailsSheet
        {...makeProps({ opensExpanded: true })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(400);
    await settle();
    drag(300, 500);
    await settle();
    expect(offset.value).toBeCloseTo(140, 0);

    await measure(500);
    await settle();

    expect(offset.value).toBeCloseTo(140, 0);
  });

  it("opens minimized when its content grows while it slides in", async () => {
    const view = await renderSheet(
      <PlaceDetailsSheet
        {...makeProps({ visible: false, place: null })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(40);
    await settle();

    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ place: null, isLoading: true })}
        animatedBottomOffset={offset}
      />,
    );
    await settle(50);
    await measure(230);
    await settle(50);
    await view.rerender(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    expect(translateY()).toBeCloseTo(260, 0);
    expect(offset.value).toBeCloseTo(140, 0);
  });

  it.each(["end", "cancel"] as const)(
    "waits for the drag to %s before it snaps to a new height",
    async (finish) => {
      await renderSheet(
        <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
      );
      await measure(400);
      await settle();

      const finger = createGestureController(pan());
      finger.begin();
      finger.activate();
      finger.update({ translationY: -60 });
      await measure(500);
      await settle();
      expect(translateY()).toBeCloseTo(200, 0);

      finger[finish]({ translationY: -60, velocityY: 0 });
      await settle();
      expect(offset.value).toBeCloseTo(140, 0);

      await measure(400);
      await settle();
      expect(offset.value).toBeCloseTo(140, 0);
    },
  );

  it("stays expanded when another place loads after the user expanded it", async () => {
    const view = await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();
    drag(-300, -500);

    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ place: null, isLoading: true })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(230);
    await settle(50);
    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ place: { ...place, id: "N2", name: "Barbican" } })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(420);
    await settle();

    expect(offset.value).toBeCloseTo(420, 0);
  });

  it("opens minimized again after it was closed expanded", async () => {
    const view = await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();
    drag(-300, -500);
    await settle();
    expect(offset.value).toBeCloseTo(400, 0);

    await view.rerender(
      <PlaceDetailsSheet
        {...makeProps({ visible: false, place: null })}
        animatedBottomOffset={offset}
      />,
    );
    await measure(40);
    await settle();
    expect(offset.value).toBe(0);

    await view.rerender(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();
    expect(offset.value).toBeCloseTo(140, 0);
  });

  it("expands when dragged up past half way", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    drag(-200, 0);
    await settle();

    expect(translateY()).toBeCloseTo(0, 0);
  });

  it("falls back to minimized after a short drag up", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    drag(-50, 0);
    await settle();

    expect(translateY()).toBeCloseTo(260, 0);
  });

  it("resists being dragged below the minimized position and springs back", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    fireGestureHandler(pan(), [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { state: State.ACTIVE, translationY: 100 },
    ]);
    // Only a fifth of the overscroll is applied.
    expect(translateY()).toBeCloseTo(280, 0);

    fireGestureHandler(pan(), [
      { state: State.END, translationY: 100, velocityY: 0 },
    ]);
    await settle();
    expect(translateY()).toBeCloseTo(260, 0);
  });

  it("never drags above the top", async () => {
    await renderSheet(
      <PlaceDetailsSheet {...makeProps()} animatedBottomOffset={offset} />,
    );
    await measure(400);
    await settle();

    fireGestureHandler(pan(), [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: 0 },
      { state: State.ACTIVE, translationY: -900 },
    ]);

    expect(translateY()).toBe(0);
  });

  describe("when a place fails to load", () => {
    const sheetWith = (overrides: Partial<Props>) => (
      <PlaceDetailsSheet
        {...makeProps({ place: null, ...overrides })}
        animatedBottomOffset={offset}
      />
    );
    const loading = () => sheetWith({ isLoading: true });
    const failed = () => sheetWith({ isError: true });
    const loaded = () => sheetWith({ place });

    async function openLoading() {
      const view = await renderSheet(loading());
      await measure(230);
      await settle();
      expect(offset.value).toBeCloseTo(140, 0);
      return view;
    }

    it.each([230, 270, 420])(
      "shows the whole error when it is %i px high",
      async (height) => {
        const view = await openLoading();

        await view.rerender(failed());
        await measure(height);
        await settle();

        expect(offset.value).toBeCloseTo(height, 0);
      },
    );

    it("shows the whole error when the first thing it measures is an error", async () => {
      await renderSheet(failed());
      await measure(270);
      await settle();

      expect(offset.value).toBeCloseTo(270, 0);
    });

    it("shows the whole error when it opens with one", async () => {
      const view = await renderSheet(
        sheetWith({ visible: false, isError: true }),
      );
      await measure(270);
      await settle();
      expect(offset.value).toBe(0);

      await view.rerender(failed());
      await settle();

      expect(offset.value).toBeCloseTo(270, 0);
    });

    it("goes back to minimized during a retry, and up again when it fails", async () => {
      const view = await openLoading();
      await view.rerender(failed());
      await measure(270);
      await settle();

      await view.rerender(loading());
      await measure(230);
      await settle();
      expect(offset.value).toBeCloseTo(140, 0);

      await view.rerender(failed());
      await measure(270);
      await settle();
      expect(offset.value).toBeCloseTo(270, 0);
    });

    it("opens the place minimized after a retry, even if the error was dragged up", async () => {
      const view = await openLoading();
      await view.rerender(failed());
      await measure(270);
      await settle();
      drag(-100, -500);
      await settle();

      await view.rerender(loading());
      await measure(230);
      await view.rerender(loaded());
      await measure(400);
      await settle();

      expect(offset.value).toBeCloseTo(140, 0);
    });

    it("stays expanded after a retry when the user expanded it before the error", async () => {
      const view = await openLoading();
      drag(-100, -500);
      await settle();
      await view.rerender(failed());
      await measure(270);
      await settle();
      drag(100, 500);
      await settle();

      await view.rerender(loading());
      await measure(230);
      await settle();
      expect(offset.value).toBeCloseTo(230, 0);

      await view.rerender(loaded());
      await measure(400);
      await settle();
      expect(offset.value).toBeCloseTo(400, 0);
    });

    it("resists being dragged down and springs back", async () => {
      const view = await openLoading();
      await view.rerender(failed());
      await measure(270);
      await settle();

      const finger = createGestureController(pan());
      finger.begin();
      finger.activate();
      finger.update({ translationY: 100 });
      expect(translateY()).toBeCloseTo(20, 0);

      finger.end({ translationY: 100, velocityY: 800 });
      await settle();
      expect(offset.value).toBeCloseTo(270, 0);
    });

    it("closes while it shows an error", async () => {
      const view = await openLoading();
      await view.rerender(failed());
      await measure(270);
      await settle();

      await view.rerender(sheetWith({ visible: false }));
      await measure(40);
      await settle();

      expect(offset.value).toBe(0);
    });
  });
});
