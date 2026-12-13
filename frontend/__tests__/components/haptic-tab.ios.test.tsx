import { Text } from "react-native";
import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";

import { HapticTab } from "@/components/haptic-tab";

type HapticTabProps = React.ComponentProps<typeof HapticTab>;

// PlatformPressable reads the navigation theme, which a tab navigator provides.
function renderTab(props: Partial<HapticTabProps> = {}) {
  return render(
    <ThemeProvider value={DefaultTheme}>
      <HapticTab accessibilityLabel="Map" {...props}>
        <Text>Map</Text>
      </HapticTab>
    </ThemeProvider>,
  );
}

describe("HapticTab (iOS)", () => {
  it("plays a light haptic and forwards press-in to the navigator", async () => {
    const onPressIn = jest.fn();
    await renderTab({ onPressIn });

    await fireEvent(screen.getByRole("button", { name: "Map" }), "pressIn", {
      nativeEvent: {},
    });

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(onPressIn).toHaveBeenCalledTimes(1);
  });

  it("plays the haptic even without a press-in handler", async () => {
    await renderTab();

    await fireEvent(screen.getByRole("button", { name: "Map" }), "pressIn", {
      nativeEvent: {},
    });

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });
});
