import React from "react";
import { Text, type ColorValue } from "react-native";
import { fireEvent, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";

import { AnimatedTabBar } from "@/components/animated-tab-bar";
import { renderWithProviders } from "@/test/utils";

type TabBarProps = React.ComponentProps<typeof AnimatedTabBar>;
type Options = TabBarProps["descriptors"][string]["options"] & {
  tabBarTestID?: string;
};

interface Tab {
  name: string;
  params?: object;
  options?: Options;
}

function iconFor(name: string) {
  return function TabIcon({
    focused,
    color,
    size,
  }: {
    focused: boolean;
    color: ColorValue;
    size: number;
  }) {
    return (
      <Text
        testID={`icon-${name}`}
      >{`${name} ${focused ? "on" : "off"} ${String(color)} ${size}`}</Text>
    );
  };
}

const MAP: Tab = {
  name: "map",
  options: { title: "Map", tabBarIcon: iconFor("map") },
};
const CHATS: Tab = {
  name: "chats",
  params: { filter: "all" },
  options: { title: "Chats", tabBarIcon: iconFor("chats") },
};
const FRIENDS: Tab = {
  name: "friends",
  options: { title: "Friends", tabBarIcon: iconFor("friends") },
};

/** The props React Navigation passes to a custom tab bar, built by hand. */
function buildProps(tabs: Tab[], index: number, defaultPrevented = false) {
  const routes = tabs.map((tab) => ({
    key: `${tab.name}-key`,
    name: tab.name,
    params: tab.params,
  }));
  const descriptors = Object.fromEntries(
    tabs.map((tab) => [`${tab.name}-key`, { options: tab.options ?? {} }]),
  );
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented })),
    navigate: jest.fn(),
  };
  const props = {
    state: {
      index,
      routes,
      key: "tabs",
      routeNames: tabs.map((tab) => tab.name),
    },
    descriptors,
    navigation,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  } as unknown as TabBarProps;
  return { props, navigation };
}

const tab = (name: string) => screen.getByRole("button", { name });
/** The bar's outer view, which measures the width shared by the tabs. */
const bar = () => screen.root!;

// Colors from hooks/useTabColors.ts (light theme).
const LEMON = "hsl(43, 81%, 88%)";
const RUSSET = "hsl(22.74, 65.52%, 28.43%)";
const LAUREL = "hsl(74, 22%, 62%)";
const OLIVE = "hsl(93.1, 15.03%, 37.84%)";

describe("AnimatedTabBar", () => {
  it("renders one button per tab with icons and labels, marking the focused one", async () => {
    const { props } = buildProps(
      [
        {
          ...MAP,
          options: { ...MAP.options, tabBarAccessibilityLabel: "Map" },
        },
        {
          ...CHATS,
          options: { ...CHATS.options, tabBarAccessibilityLabel: "Chats" },
        },
        {
          ...FRIENDS,
          options: { ...FRIENDS.options, tabBarAccessibilityLabel: "Friends" },
        },
      ],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(tab("Map")).toBeSelected();
    expect(tab("Chats")).not.toBeSelected();
    expect(tab("Friends")).not.toBeSelected();
    expect(screen.getByText("Map")).toHaveStyle({ color: RUSSET });
    expect(screen.getByText("Chats")).toHaveStyle({ color: LEMON });
    expect(screen.getByTestId("icon-map")).toHaveTextContent(
      `map on ${RUSSET} 24`,
    );
    expect(screen.getByTestId("icon-chats")).toHaveTextContent(
      `chats off ${LEMON} 24`,
    );
  });

  it("uses the default colors on the map tab and the contrast bar on friends and chats", async () => {
    const tabs = [MAP, CHATS, FRIENDS];
    const view = await renderWithProviders(
      <AnimatedTabBar {...buildProps(tabs, 0).props} />,
    );
    expect(bar()).toHaveStyle({ backgroundColor: LAUREL, paddingBottom: 8 });

    await view.rerender(<AnimatedTabBar {...buildProps(tabs, 1).props} />);
    expect(bar()).toHaveStyle({ backgroundColor: OLIVE });

    await view.rerender(<AnimatedTabBar {...buildProps(tabs, 2).props} />);
    expect(bar()).toHaveStyle({ backgroundColor: OLIVE });
  });

  it("falls back from tabBarLabel to the title and then to the route name", async () => {
    const { props } = buildProps(
      [
        { name: "map", options: { tabBarLabel: "Explore", title: "Map" } },
        { name: "chats", options: { title: "Messages" } },
        { name: "friends" },
      ],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(screen.getByText("Explore")).toBeOnTheScreen();
    expect(screen.queryByText("Map")).toBeNull();
    expect(screen.getByText("Messages")).toBeOnTheScreen();
    expect(screen.getByText("friends")).toBeOnTheScreen();
  });

  it("renders a label function with the tab state", async () => {
    const label = jest.fn(({ focused, color, position, children }) => (
      <Text>{`${children}:${focused}:${color}:${position}`}</Text>
    ));
    const { props } = buildProps(
      [MAP, { name: "chats", options: { tabBarLabel: label } }],
      1,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    // Chats is focused, so the contrast bar's active label color is used.
    expect(
      screen.getByText(`chats:true:${LEMON}:below-icon`),
    ).toBeOnTheScreen();
  });

  it("navigates to an unfocused tab with a light haptic", async () => {
    const { props, navigation } = buildProps(
      [
        MAP,
        {
          ...CHATS,
          options: { ...CHATS.options, tabBarAccessibilityLabel: "Chats" },
        },
      ],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    await fireEvent.press(tab("Chats"));

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(navigation.emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "chats-key",
      canPreventDefault: true,
    });
    expect(navigation.navigate).toHaveBeenCalledWith("chats", {
      filter: "all",
    });
  });

  it("does not navigate when the focused tab is pressed again", async () => {
    const { props, navigation } = buildProps(
      [
        {
          ...MAP,
          options: { ...MAP.options, tabBarAccessibilityLabel: "Map" },
        },
        CHATS,
      ],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    await fireEvent.press(tab("Map"));

    expect(navigation.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: "tabPress", target: "map-key" }),
    );
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it("does not navigate when a listener prevents the tab press", async () => {
    const { props, navigation } = buildProps(
      [
        MAP,
        {
          ...CHATS,
          options: { ...CHATS.options, tabBarAccessibilityLabel: "Chats" },
        },
      ],
      0,
      true,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    await fireEvent.press(tab("Chats"));

    expect(navigation.emit).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it("emits tabLongPress on a long press", async () => {
    const { props, navigation } = buildProps(
      [
        MAP,
        {
          ...CHATS,
          options: { ...CHATS.options, tabBarAccessibilityLabel: "Chats" },
        },
      ],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    await fireEvent(tab("Chats"), "longPress");

    expect(navigation.emit).toHaveBeenCalledWith({
      type: "tabLongPress",
      target: "chats-key",
    });
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it("shows a numeric badge with a ring in the bar color", async () => {
    const { props } = buildProps(
      [MAP, { ...CHATS, options: { ...CHATS.options, tabBarBadge: 3 } }],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    const badge = screen.getByText("3");
    expect(badge).toBeOnTheScreen();
    expect(badge.parent!.parent!).toHaveStyle({
      borderColor: LAUREL,
      borderWidth: 2,
    });
  });

  it("caps large badge counts", async () => {
    const { props } = buildProps(
      [MAP, { ...CHATS, options: { ...CHATS.options, tabBarBadge: 150 } }],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(screen.getByText("99+")).toBeOnTheScreen();
  });

  it("shows no badge when the tab has none or a non-numeric one", async () => {
    const { props } = buildProps(
      [{ ...MAP, options: { ...MAP.options, tabBarBadge: "new" } }, CHATS],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(screen.queryByText("new")).toBeNull();
  });

  it("renders tabs without an icon", async () => {
    const { props } = buildProps(
      [{ name: "map", options: { title: "Map" } }, CHATS],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(screen.getByText("Map")).toBeOnTheScreen();
    expect(screen.queryByTestId("icon-map")).toBeNull();
    expect(screen.getByTestId("icon-chats")).toBeOnTheScreen();
  });

  it("passes the legacy tabBarTestID option to the tab button", async () => {
    const { props } = buildProps(
      [{ ...MAP, options: { ...MAP.options, tabBarTestID: "map-tab" } }, CHATS],
      0,
    );
    await renderWithProviders(<AnimatedTabBar {...props} />);

    expect(screen.getByTestId("map-tab")).toHaveTextContent(/Map/);
  });

  // Actual: React Navigation 7 names this option `tabBarButtonTestID`, but the bar reads
  // `(options as any).tabBarTestID` (the v6 name), so the v7 option is ignored.
  // Expected: the tab button gets the testID from `tabBarButtonTestID`.
  it.failing(
    "[BUG SCRUM-185] passes the tabBarButtonTestID option to the tab button",
    async () => {
      const { props } = buildProps(
        [
          {
            ...MAP,
            options: { ...MAP.options, tabBarButtonTestID: "map-tab" },
          },
          CHATS,
        ],
        0,
      );
      await renderWithProviders(<AnimatedTabBar {...props} />);

      expect(screen.getByTestId("map-tab")).toBeOnTheScreen();
    },
  );

  it("draws the sliding bubble once the bar has been measured", async () => {
    const { props } = buildProps([MAP, CHATS, FRIENDS], 1);
    await renderWithProviders(<AnimatedTabBar {...props} />);
    expect(bar().children).toHaveLength(1);

    await fireEvent.layout(bar(), { width: 0, height: 62 });
    expect(bar().children).toHaveLength(1);

    await fireEvent.layout(bar(), { width: 360, height: 62 });
    expect(bar().children).toHaveLength(2);
    expect(bar().children[0]).toHaveStyle({
      backgroundColor: LEMON,
      width: 56,
      height: 32,
    });

    await fireEvent.layout(bar(), { width: 360, height: 62 });
    expect(bar().children).toHaveLength(2);
  });
});
