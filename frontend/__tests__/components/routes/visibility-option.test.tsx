import { fireEvent, render, screen } from "@testing-library/react-native";

import { VisibilityOption } from "@/components/routes/visibility-option";

function dots() {
  return screen.container.queryAll(
    (node) =>
      typeof node.props.className === "string" &&
      node.props.className.includes("h-3 w-3"),
  );
}

describe("VisibilityOption", () => {
  it("shows a checked radio with a filled dot when selected", async () => {
    await render(
      <VisibilityOption
        title="Everyone"
        description="Anyone on Shmap"
        selected
        onPress={jest.fn()}
      />,
    );

    const radio = screen.getByRole("radio", { name: /Everyone/ });
    expect(radio).toBeChecked();
    expect(radio).toBeEnabled();
    expect(screen.getByText("Anyone on Shmap")).toBeOnTheScreen();
    expect(dots()).toHaveLength(1);
  });

  it("shows an empty ring when not selected and reports presses", async () => {
    const onPress = jest.fn();
    await render(
      <VisibilityOption
        title="Only participants"
        description="Only people who took part"
        selected={false}
        onPress={onPress}
      />,
    );

    const radio = screen.getByRole("radio", { name: /Only participants/ });
    expect(radio).not.toBeChecked();
    expect(dots()).toHaveLength(0);

    await fireEvent.press(radio);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ignores presses while disabled", async () => {
    const onPress = jest.fn();
    await render(
      <VisibilityOption
        title="Everyone"
        description="Anyone on Shmap"
        selected={false}
        disabled
        onPress={onPress}
      />,
    );

    const radio = screen.getByRole("radio", { name: /Everyone/ });
    expect(radio).toBeDisabled();

    await fireEvent.press(radio);
    expect(onPress).not.toHaveBeenCalled();
  });
});
