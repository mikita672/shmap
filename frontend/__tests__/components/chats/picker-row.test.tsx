import { fireEvent, screen } from "@testing-library/react-native";

import { PickerRow } from "@/components/chats/picker-row";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, imageUris, materialGlyph } from "./chats.helpers";

describe("PickerRow", () => {
  it("is an unchecked checkbox by default and toggles on press", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <PickerRow
        name="Anna Nowak"
        subtitle="@anna"
        avatarUrl="https://cdn.shmap.test/anna.jpg"
        onPress={onPress}
      />,
    );

    const row = screen.getByRole("checkbox", { name: /Anna Nowak/ });
    expect(row).not.toBeChecked();
    expect(row).toBeEnabled();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("check"))).not.toBeOnTheScreen();
    expect(hostsWithClass("border-picker-ring")).toHaveLength(1);
    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);

    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows a check when selected", async () => {
    await renderWithProviders(
      <PickerRow
        name="Anna"
        subtitle="@anna"
        selected="on"
        onPress={jest.fn()}
      />,
    );

    const row = screen.getByRole("checkbox", { name: /Anna/ });
    expect(row).toBeChecked();
    expect(row).toBeEnabled();
    expect(screen.getByText(materialGlyph("check"))).toBeOnTheScreen();
    expect(hostsWithClass("opacity-55")).toHaveLength(0);
  });

  it("shows existing members checked, dimmed and not pressable", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <PickerRow
        group
        name="Weekend crew"
        subtitle="Already in the group"
        selected="member"
        onPress={onPress}
      />,
    );

    const row = screen.getByRole("checkbox", { name: /Weekend crew/ });
    expect(row).toBeChecked();
    expect(row).toBeDisabled();
    expect(screen.getByText(materialGlyph("groups"))).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("check"))).toBeOnTheScreen();
    expect(hostsWithClass("opacity-55")).toHaveLength(1);

    await fireEvent.press(row);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("is a plain button without the check circle when showCheck is off", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <PickerRow
        name="Jan Kowalski"
        subtitle="you"
        showCheck={false}
        onPress={onPress}
      />,
    );

    expect(screen.queryByRole("checkbox")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /Jan Kowalski/ }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(hostsWithClass("border-picker-ring")).toHaveLength(0);
  });

  it("has no role and is disabled without check or handler", async () => {
    await renderWithProviders(
      <PickerRow name="Jan Kowalski" subtitle="you" showCheck={false} />,
    );

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(screen.getByText("Jan Kowalski")).toBeOnTheScreen();
  });
});
