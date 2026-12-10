import { fireEvent, render, screen } from "@testing-library/react-native";

import { AddPlaceButton } from "@/components/routes/add-place-button";
import { materialGlyph } from "./routes.helpers";

describe("AddPlaceButton", () => {
  it("shows the label with a plus icon and calls onPress", async () => {
    const onPress = jest.fn();
    await render(<AddPlaceButton label="Add place" onPress={onPress} />);

    const button = screen.getByRole("button", { name: /Add place/ });
    expect(button).toBeEnabled();
    expect(screen.getByText(materialGlyph("add"))).toBeOnTheScreen();
    expect(button.props.className).not.toContain("opacity-50");

    await fireEvent.press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("explains a full route and cannot be pressed", async () => {
    const onPress = jest.fn();
    await render(<AddPlaceButton label="Add place" isFull onPress={onPress} />);

    const button = screen.getByRole("button", {
      name: "Route is full · 10 stops",
    });
    expect(button).toBeDisabled();
    expect(button.props.className).toContain("opacity-50");
    expect(screen.queryByText(materialGlyph("add"))).not.toBeOnTheScreen();
    expect(screen.queryByText("Add place")).not.toBeOnTheScreen();

    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("is disabled when asked to be", async () => {
    await render(
      <AddPlaceButton label="Adding…" disabled onPress={jest.fn()} />,
    );

    expect(screen.getByRole("button", { name: /Adding…/ })).toBeDisabled();
  });

  it("is disabled without an onPress handler", async () => {
    await render(<AddPlaceButton label="Add to route" />);

    expect(screen.getByRole("button", { name: /Add to route/ })).toBeDisabled();
  });
});
