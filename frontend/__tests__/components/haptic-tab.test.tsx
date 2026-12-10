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

describe("HapticTab (Android)", () => {
  it("forwards press-in to the navigator without haptics outside iOS", async () => {
    const onPressIn = jest.fn();
    await renderTab({ onPressIn });

    await fireEvent(screen.getByRole("button", { name: "Map" }), "pressIn", {
      nativeEvent: {},
    });

    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("works without a press-in handler and still reports the press", async () => {
    const onPress = jest.fn();
    await renderTab({ onPress });

    const tab = screen.getByRole("button", { name: "Map" });
    await fireEvent(tab, "pressIn", { nativeEvent: {} });
    await fireEvent.press(tab);

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
