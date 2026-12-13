import { fireEvent, screen } from "@testing-library/react-native";

import { MemberChip } from "@/components/chats/member-chip";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./chats.helpers";

describe("MemberChip", () => {
  it("shows the name with a close icon and removes the member on press", async () => {
    const onRemove = jest.fn();
    await renderWithProviders(<MemberChip name="Anna" onRemove={onRemove} />);

    const chip = screen.getByRole("button", { name: "Remove Anna" });
    expect(chip).toBeEnabled();
    expect(screen.getByText("Anna")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("close"))).toBeOnTheScreen();

    await fireEvent.press(chip);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("is disabled without a remove handler", async () => {
    await renderWithProviders(<MemberChip name="Anna" className="mr-2" />);

    expect(screen.getByRole("button", { name: "Remove Anna" })).toBeDisabled();
  });
});
