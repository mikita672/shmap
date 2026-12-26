import React from "react";
import { act } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";

import { AnimatedTabBar } from "@/components/animated-tab-bar";
import { renderWithProviders } from "@/test/utils";

// RNTL cannot render react-native-web's Pressable (see test/README.md "Web project limits").
jest.mock("react-native-web/dist/exports/Pressable", () => {
  const ReactActual = jest.requireActual<typeof React>("react");
  return {
    __esModule: true,
    default: (props: object) => ReactActual.createElement("Pressable", props),
  };
});

type TabBarProps = React.ComponentProps<typeof AnimatedTabBar>;

describe("AnimatedTabBar (web)", () => {
  it("navigates without haptics on web", async () => {
    const emitter = { emit: jest.fn(() => ({ defaultPrevented: false })) };
    const navigateToTab = jest.fn();
    // Label functions that render nothing keep the tree free of text (web limits).
    const options = { tabBarLabel: () => null };
    const props = {
      state: {
        index: 0,
        routes: [
          { key: "map-key", name: "map" },
          { key: "chats-key", name: "chats" },
        ],
      },
      descriptors: { "map-key": { options }, "chats-key": { options } },
      emitter,
      navigateToTab,
    } as unknown as TabBarProps;

    const view = await renderWithProviders(<AnimatedTabBar {...props} />);
    const buttons = view.root!.queryAll((node) => node.type === "Pressable");
    await act(() => buttons[1].props.onPress());

    expect(buttons).toHaveLength(2);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(navigateToTab).toHaveBeenCalledWith("chats-key");
  });
});
