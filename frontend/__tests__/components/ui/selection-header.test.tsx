import { screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SelectionHeader } from "@/components/ui/selection-header";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("SelectionHeader", () => {
  it("shows how many items are selected", async () => {
    await renderWithProviders(
      <SelectionHeader count={3} onClose={jest.fn()} />,
    );

    expect(
      screen.getByRole("heading", { name: "3 selected" }),
    ).toBeOnTheScreen();
  });

  it("leaves selection mode from the close button", async () => {
    const onClose = jest.fn();
    await renderWithProviders(<SelectionHeader count={1} onClose={onClose} />);

    const close = screen.getByRole("button", { name: "Cancel selection" });
    expect(close).toHaveTextContent(materialGlyph("close"));
    await userEvent.setup().press(close);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, 48],
    [60, 68],
  ])(
    "with a %i px top inset sits %i px from the top",
    async (top, marginTop) => {
      await renderWithProviders(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 640 },
            insets: { top, bottom: 0, left: 0, right: 0 },
          }}
        >
          <SelectionHeader count={2} onClose={jest.fn()} />
        </SafeAreaProvider>,
      );

      expect(
        screen.getByRole("heading", { name: "2 selected" }).parent,
      ).toHaveStyle({
        marginTop,
      });
    },
  );
});
