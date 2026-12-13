import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { StopDragHandle, StopRow } from "@/components/routes/stop-row";
import { materialGlyph } from "./routes.helpers";

function connectorLines() {
  return screen.container
    .queryAll(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.includes("w-0.5"),
    )
    .map((node) =>
      node.props.className.includes("top-0") ? "above" : "below",
    );
}

describe("StopRow", () => {
  it("shows the numbered stop, its name and subtitle, and reports presses", async () => {
    const onPress = jest.fn();
    await render(
      <StopRow
        number={2}
        name="Palace of Culture"
        subtitle="Added by you · Attraction"
        lineAbove
        lineBelow
        trailing={<Text>trailing</Text>}
        onPress={onPress}
      />,
    );

    const row = screen.getByRole("button", {
      name: "Stop 2: Palace of Culture",
    });
    expect(row).toBeEnabled();
    expect(screen.getByText("2")).toBeOnTheScreen();
    expect(screen.getByText("Added by you · Attraction")).toBeOnTheScreen();
    expect(screen.getByText("trailing")).toBeOnTheScreen();
    expect(connectorLines()).toEqual(["above", "below"]);

    await fireEvent.press(row);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("draws no connector lines for a single stop and is disabled without a handler", async () => {
    await render(
      <StopRow
        number={1}
        name="Barbican"
        subtitle=""
        lineAbove={false}
        lineBelow={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Stop 1: Barbican" }),
    ).toBeDisabled();
    expect(connectorLines()).toEqual([]);
  });

  it.each([
    [true, false, ["above"]],
    [false, true, ["below"]],
  ])(
    "lineAbove=%p lineBelow=%p draws %p",
    async (lineAbove, lineBelow, lines) => {
      await render(
        <StopRow
          number={1}
          name="Barbican"
          subtitle=""
          lineAbove={lineAbove}
          lineBelow={lineBelow}
        />,
      );

      expect(connectorLines()).toEqual(lines);
    },
  );
});

describe("StopDragHandle", () => {
  it("is labelled for reordering", async () => {
    await render(<StopDragHandle />);

    expect(screen.getByLabelText("Drag to reorder")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("drag-handle"))).toBeOnTheScreen();
  });
});
