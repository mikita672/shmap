import React from "react";
import Animated, { getAnimatedStyle } from "react-native-reanimated";
import { act, screen } from "@testing-library/react-native";

import { useSlidingPill } from "@/hooks/useSlidingPill";
import { renderWithProviders } from "@/test/utils";

// The hook returns an animated style; a tiny host view lets Reanimated's Jest helpers
// read the style it currently applies.
function Pill({ index, offset }: { index: number; offset: number }) {
  const style = useSlidingPill(index, offset);
  return <Animated.View testID="pill" style={style} />;
}

type Transform = [
  { translateX: number },
  { scaleX: number },
  { scaleY: number },
];

function currentTransform() {
  const { transform } = getAnimatedStyle(screen.getByTestId("pill")) as {
    transform: Transform;
  };
  const [{ translateX }, { scaleX }, { scaleY }] = transform;
  return { translateX, scaleX, scaleY };
}

async function advance(ms: number) {
  await act(() => jest.advanceTimersByTime(ms));
}

describe("useSlidingPill", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts at the given offset, undeformed", async () => {
    await renderWithProviders(<Pill index={1} offset={120} />);

    expect(currentTransform()).toEqual({
      translateX: 120,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it("slides to a new tab while stretching and squashing, then settles", async () => {
    const view = await renderWithProviders(<Pill index={0} offset={0} />);

    await view.rerender(<Pill index={1} offset={100} />);
    await advance(65);

    const midway = currentTransform();
    expect(midway.translateX).toBeGreaterThan(0);
    expect(midway.translateX).toBeLessThan(110);
    expect(midway.scaleX).toBeCloseTo(1.18, 1);
    expect(midway.scaleY).toBeCloseTo(0.9, 1);

    await advance(1000);
    const settled = currentTransform();
    expect(settled.translateX).toBeCloseTo(100, 1);
    expect(settled.scaleX).toBeCloseTo(1, 5);
    expect(settled.scaleY).toBeCloseTo(1, 5);
  });

  it("deforms more for a longer jump, up to a cap", async () => {
    const view = await renderWithProviders(<Pill index={0} offset={0} />);

    await view.rerender(<Pill index={4} offset={400} />);
    await advance(65);

    // 4 tabs away would be 1.72 / 0.6; the stretch is capped at 1.35 and the squash at 0.8.
    expect(currentTransform().scaleX).toBeCloseTo(1.35, 1);
    expect(currentTransform().scaleY).toBeCloseTo(0.8, 1);
  });

  it("deforms the same way when moving left", async () => {
    const view = await renderWithProviders(<Pill index={2} offset={200} />);

    await view.rerender(<Pill index={0} offset={0} />);
    await advance(65);

    expect(currentTransform().scaleX).toBeCloseTo(1.35, 1);
    expect(currentTransform().scaleY).toBeCloseTo(0.8, 1);
    await advance(1000);
    expect(currentTransform().translateX).toBeCloseTo(0, 1);
  });

  it("jumps without animation when only the offset changes (e.g. after a layout change)", async () => {
    const view = await renderWithProviders(<Pill index={1} offset={100} />);

    await view.rerender(<Pill index={1} offset={140} />);
    await advance(16);

    expect(currentTransform()).toEqual({
      translateX: 140,
      scaleX: 1,
      scaleY: 1,
    });
  });
});
