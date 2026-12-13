import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { getAnimatedStyle } from "react-native-reanimated";

import { TravelModeSwitch } from "@/components/routes/travel-mode-switch";

function pill() {
  const [node] = screen.container.queryAll(
    (candidate) =>
      typeof candidate.props.className === "string" &&
      candidate.props.className.includes("bg-action-chip"),
  );
  return node;
}

describe("TravelModeSwitch", () => {
  it("marks the selected travel mode and slides the pill under it", async () => {
    await render(
      <TravelModeSwitch value="DRIVING" onValueChange={jest.fn()} />,
    );

    expect(screen.root).toHaveProp("accessibilityRole", "tablist");
    expect(screen.getByRole("tab", { name: "Driving" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Walking" })).not.toBeSelected();
    // 3 px padding + one 48 px segment + 2 px gap.
    expect(getAnimatedStyle(pill()).transform).toContainEqual({
      translateX: 53,
    });
  });

  it("switches mode with a light haptic", async () => {
    const onValueChange = jest.fn();
    await render(
      <TravelModeSwitch value="WALKING" onValueChange={onValueChange} />,
    );

    await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(onValueChange).toHaveBeenCalledWith("DRIVING");
  });

  it("ignores a press on the selected mode", async () => {
    const onValueChange = jest.fn();
    await render(
      <TravelModeSwitch value="WALKING" onValueChange={onValueChange} />,
    );

    await fireEvent.press(screen.getByRole("tab", { name: "Walking" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("still switches when haptics fail", async () => {
    jest
      .mocked(Haptics.impactAsync)
      .mockRejectedValueOnce(new Error("Haptics unavailable"));
    const onValueChange = jest.fn();
    await render(
      <TravelModeSwitch value="DRIVING" onValueChange={onValueChange} />,
    );

    await fireEvent.press(screen.getByRole("tab", { name: "Walking" }));

    expect(onValueChange).toHaveBeenCalledWith("WALKING");
  });

  it("skips haptics on the web", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const onValueChange = jest.fn();
    await render(
      <TravelModeSwitch value="WALKING" onValueChange={onValueChange} />,
    );

    await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));

    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(onValueChange).toHaveBeenCalledWith("DRIVING");
  });

  it("is a dimmed, read-only switch without a handler", async () => {
    await render(<TravelModeSwitch value="WALKING" className="ml-2" />);

    const tablist = screen.root!;
    expect(tablist.props.className).toContain("opacity-50");
    expect(tablist.props.className).toContain("ml-2");
    expect(screen.getByRole("tab", { name: "Walking" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Driving" })).toBeDisabled();

    await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
