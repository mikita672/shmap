import { screen, userEvent } from "@testing-library/react-native";

import { SheetItem } from "@/components/ui/sheet-item";
import { renderWithProviders } from "@/test/utils";

describe("SheetItem", () => {
  it("is a menu item that calls onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(<SheetItem label="Mute" onPress={onPress} />);

    await userEvent
      .setup()
      .press(screen.getByRole("menuitem", { name: "Mute" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows an optional description", async () => {
    await renderWithProviders(
      <SheetItem label="Mute" description="Hide their routes from your feed" />,
    );

    expect(screen.getByRole("menuitem", { name: /Mute/ })).toHaveTextContent(
      "MuteHide their routes from your feed",
    );
  });

  it("cannot be pressed while disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <SheetItem label="Block" disabled onPress={onPress} />,
    );

    const item = screen.getByRole("menuitem", { name: "Block" });
    expect(item).toBeDisabled();
    await userEvent.setup().press(item);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, "text-card-title"],
    ["default", "text-card-title"],
    ["danger", "text-card-danger"],
  ] as const)("uses the %s tone for the label", async (tone, textClass) => {
    await renderWithProviders(
      <SheetItem label="Remove" tone={tone} className="mt-1" />,
    );

    expect(screen.getByText("Remove").props.className).toContain(textClass);
  });
});
