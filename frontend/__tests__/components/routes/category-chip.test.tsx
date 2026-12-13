import { fireEvent, render, screen } from "@testing-library/react-native";

import { CategoryChip } from "@/components/routes/category-chip";
import { materialGlyph } from "./routes.helpers";

describe("CategoryChip", () => {
  it("is a selected toggle button when on", async () => {
    const onPress = jest.fn();
    await render(
      <CategoryChip category="MUSEUMS" variant="on" onPress={onPress} />,
    );

    const chip = screen.getByRole("button", { name: "Museums" });
    expect(chip).toBeSelected();
    expect(chip).toBeEnabled();
    expect(chip.props.className).toContain("bg-primary");
    expect(screen.getByText(materialGlyph("museum"))).toBeOnTheScreen();

    await fireEvent.press(chip);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is an unselected toggle button when off", async () => {
    await render(
      <CategoryChip category="CAFES" variant="off" onPress={jest.fn()} />,
    );

    const chip = screen.getByRole("button", { name: "Cafés" });
    expect(chip).not.toBeSelected();
    expect(chip.props.className).toContain("border");
  });

  it("is static text with the count when it has no handler", async () => {
    await render(<CategoryChip category="PARKS" variant="tonal" count={3} />);

    const chip = screen.getByLabelText("Parks, 3");
    expect(chip).toHaveProp("accessibilityRole", "text");
    expect(chip).toBeDisabled();
    expect(chip).not.toBeSelected();
    expect(chip.props.className).not.toContain("active:opacity-80");
    expect(screen.getByText("3")).toBeOnTheScreen();
  });

  it("shows no count when none is given", async () => {
    await render(
      <CategoryChip category="CHURCHES" variant="tonal" className="mr-2" />,
    );

    const chip = screen.getByLabelText("Churches");
    expect(chip.props.className).toContain("mr-2");
    expect(screen.getByText("Churches")).toBeOnTheScreen();
    expect(screen.queryByText(/\d/)).not.toBeOnTheScreen();
  });
});
