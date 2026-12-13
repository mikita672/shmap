import { useState } from "react";
import { Platform } from "react-native";
import { getAnimatedStyle } from "react-native-reanimated";
import {
  act,
  fireEvent,
  screen,
  userEvent,
} from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import type { TestInstance } from "test-renderer";

import {
  SegmentedControl,
  type Segment,
} from "@/components/ui/segmented-control";
import { renderWithProviders } from "@/test/utils";

type Tab = "friends" | "requests" | "add";

const SEGMENTS: readonly Segment<Tab>[] = [
  { value: "friends", label: "Friends" },
  { value: "requests", label: "Requests", badge: 3 },
  { value: "add", label: "Add" },
];

// The tab list View is not an accessibility element (no `accessible`), so RNTL role
// queries skip it; it is reached as the parent of the tabs.
function tabList(): TestInstance {
  return screen.getAllByRole("tab")[0].parent!;
}

// The sliding pill is a decorative Animated.View inside the tab list, the only child
// that is not a tab.
function queryPill(): TestInstance | undefined {
  return tabList().children.find(
    (child): child is TestInstance =>
      typeof child !== "string" && child.props.accessibilityRole !== "tab",
  );
}

function pillTranslateX(): number {
  const { transform } = getAnimatedStyle(queryPill()!) as {
    transform: [{ translateX: number }, ...unknown[]];
  };
  return transform[0].translateX;
}

async function layOut(width: number) {
  await fireEvent.layout(tabList(), { width, height: 48 });
}

function ControlledControl({ initial = "friends" as Tab }) {
  const [value, setValue] = useState<Tab>(initial);
  return (
    <SegmentedControl
      segments={SEGMENTS}
      value={value}
      onValueChange={setValue}
    />
  );
}

describe("SegmentedControl", () => {
  it("renders one tab per segment and marks the selected one", async () => {
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="requests"
        onValueChange={jest.fn()}
      />,
    );

    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: /Requests/ })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Friends" })).not.toBeSelected();
    expect(screen.getByRole("tab", { name: "Add" })).not.toBeSelected();
  });

  it("shows a badge only on segments that have one", async () => {
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={jest.fn()}
      />,
    );

    expect(screen.getByRole("tab", { name: /Requests/ })).toHaveTextContent(
      "Requests3",
    );
    expect(screen.getByRole("tab", { name: "Friends" })).toHaveTextContent(
      "Friends",
    );
  });

  it("hides a zero badge", async () => {
    await renderWithProviders(
      <SegmentedControl
        segments={[
          { value: "friends", label: "Friends" },
          { value: "requests", label: "Requests", badge: 0 },
        ]}
        value="friends"
        onValueChange={jest.fn()}
      />,
    );

    expect(screen.getByRole("tab", { name: "Requests" })).toHaveTextContent(
      "Requests",
    );
  });

  it("selects another segment with a light haptic tap", async () => {
    const onValueChange = jest.fn();
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.setup().press(screen.getByRole("tab", { name: "Add" }));

    expect(onValueChange).toHaveBeenCalledWith("add");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("ignores a press on the selected segment", async () => {
    const onValueChange = jest.fn();
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.setup().press(screen.getByRole("tab", { name: "Friends" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("skips haptics on the web", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const onValueChange = jest.fn();
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.setup().press(screen.getByRole("tab", { name: "Add" }));

    expect(onValueChange).toHaveBeenCalledWith("add");
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("still switches when the haptic engine fails", async () => {
    jest
      .mocked(Haptics.impactAsync)
      .mockRejectedValueOnce(new Error("no haptics"));
    const onValueChange = jest.fn();
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.setup().press(screen.getByRole("tab", { name: "Add" }));
    await act(async () => {});

    expect(onValueChange).toHaveBeenCalledWith("add");
  });

  it("gives the tab list its testID and each tab a value-suffixed one", async () => {
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={jest.fn()}
        testID="friends-hub-tabs"
      />,
    );

    expect(screen.getByTestId("friends-hub-tabs")).toBe(tabList());
    expect(screen.getByTestId("friends-hub-tabs-requests")).toBe(
      screen.getByRole("tab", { name: /Requests/ }),
    );
  });

  it("leaves the tabs without testIDs when it has none", async () => {
    await renderWithProviders(
      <SegmentedControl
        segments={SEGMENTS}
        value="friends"
        onValueChange={jest.fn()}
      />,
    );

    for (const tab of screen.getAllByRole("tab")) {
      expect(tab).not.toHaveProp("testID");
    }
  });

  describe("sliding pill", () => {
    it("is not drawn until the track has been measured", async () => {
      await renderWithProviders(
        <SegmentedControl
          segments={SEGMENTS}
          value="friends"
          onValueChange={jest.fn()}
        />,
      );

      expect(queryPill()).toBeUndefined();
    });

    it("is sized to one segment and placed under the selected one", async () => {
      await renderWithProviders(
        <SegmentedControl
          segments={SEGMENTS}
          value="add"
          onValueChange={jest.fn()}
        />,
      );

      // (308 - 2 * 4 padding - 2 * 4 gaps) / 3 segments = 97.33 px each.
      await layOut(308);

      const width = (308 - 8 - 8) / 3;
      expect(queryPill()).toHaveStyle({ width });
      expect(pillTranslateX()).toBeCloseTo(4 + 2 * (width + 4), 5);
    });

    it("sits under the first segment when the value matches none", async () => {
      await renderWithProviders(
        <SegmentedControl
          segments={SEGMENTS}
          value={"unknown" as Tab}
          onValueChange={jest.fn()}
        />,
      );

      await layOut(308);

      expect(pillTranslateX()).toBe(4);
      for (const tab of screen.getAllByRole("tab"))
        expect(tab).not.toBeSelected();
    });

    it("slides to the newly selected segment", async () => {
      jest.useFakeTimers();
      try {
        await renderWithProviders(<ControlledControl />);
        await layOut(308);
        expect(pillTranslateX()).toBe(4);

        await userEvent
          .setup({ advanceTimers: jest.advanceTimersByTime })
          .press(screen.getByRole("tab", { name: /Requests/ }));
        await act(() => jest.advanceTimersByTime(1000));

        const width = (308 - 8 - 8) / 3;
        expect(screen.getByRole("tab", { name: /Requests/ })).toBeSelected();
        expect(pillTranslateX()).toBeCloseTo(4 + width + 4, 1);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
