import { screen, userEvent, within } from "@testing-library/react-native";

import {
  ConfirmCard,
  type ConfirmCardProps,
} from "@/components/ui/confirm-card";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

function renderCard(props: Partial<ConfirmCardProps> = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const view = renderWithProviders(
    <ConfirmCard
      icon="block"
      title="Block Anna?"
      message="She won't be able to find you."
      confirmLabel="Block"
      pendingLabel="Blocking…"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { view, onConfirm, onCancel };
}

describe("ConfirmCard", () => {
  it("shows the icon, title and message", async () => {
    await renderCard().view;

    expect(screen.getByText("Block Anna?")).toBeOnTheScreen();
    expect(
      screen.getByText("She won't be able to find you."),
    ).toBeOnTheScreen();
    // Once in the header circle and once inside the destructive button.
    expect(screen.getAllByText(materialGlyph("block"))).toHaveLength(2);
  });

  it("confirms and cancels through the two buttons", async () => {
    const { view, onConfirm, onCancel } = renderCard();
    await view;
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: /Block$/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("is destructive by default: the icon repeats inside a medium-weight confirm label", async () => {
    await renderCard().view;

    const confirm = screen.getByRole("button", { name: /Block$/ });
    expect(within(confirm).getByText(materialGlyph("block"))).toBeOnTheScreen();
    expect(within(confirm).getByText("Block").props.className).toContain(
      "font-medium",
    );
    expect(within(confirm).getByText("Block").props.className).toContain(
      "text-white",
    );
  });

  it("drops the icon from a non-destructive confirm button", async () => {
    await renderCard({ destructive: false, icon: "logout", confirmLabel: "OK" })
      .view;

    const confirm = screen.getByRole("button", { name: "OK" });
    expect(
      within(confirm).queryByText(materialGlyph("logout")),
    ).not.toBeOnTheScreen();
    expect(within(confirm).getByText("OK").props.className).toContain(
      "text-primary-foreground",
    );
  });

  it("shows the pending label and disables both buttons while pending", async () => {
    const { view, onConfirm, onCancel } = renderCard({ isPending: true });
    await view;
    const user = userEvent.setup();

    const confirm = screen.getByRole("button", { name: /Blocking…$/ });
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(screen.queryByText("Block")).not.toBeOnTheScreen();
    expect(confirm).toBeDisabled();
    expect(cancel).toBeDisabled();

    await user.press(confirm);
    await user.press(cancel);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("suffixes its testID onto the confirm and cancel buttons", async () => {
    const { view, onConfirm, onCancel } = renderCard({ testID: "block-user" });
    await view;
    const user = userEvent.setup();

    expect(screen.getByTestId("block-user")).toHaveTextContent(/Block Anna\?/);
    await user.press(screen.getByTestId("block-user-confirm"));
    await user.press(screen.getByTestId("block-user-cancel"));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("leaves the buttons without testIDs when it has none", async () => {
    await renderCard().view;

    for (const button of screen.getAllByRole("button")) {
      expect(button).not.toHaveProp("testID");
    }
  });
});
