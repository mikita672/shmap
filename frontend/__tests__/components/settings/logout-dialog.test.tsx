import { screen, userEvent } from "@testing-library/react-native";

import { LogoutDialog } from "@/components/settings/logout-dialog";
import { renderWithProviders } from "@/test/utils";

import { pressPopupBackdrop, requestModalClose } from "../ui/ui.helpers";

function setup(props: { visible?: boolean; isPending?: boolean } = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const rendered = renderWithProviders(
    <LogoutDialog
      visible={props.visible ?? true}
      isPending={props.isPending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { rendered, onConfirm, onCancel };
}

describe("LogoutDialog", () => {
  it("is hidden when not visible", async () => {
    await setup({ visible: false }).rendered;

    expect(screen.queryByText("Log out?")).not.toBeOnTheScreen();
  });

  it("asks to confirm logging out", async () => {
    await setup().rendered;

    expect(screen.getByText("Log out?")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "You will need to sign in again to see your routes and friends.",
      ),
    ).toBeOnTheScreen();
  });

  it("confirms from the Log out button", async () => {
    const { rendered, onConfirm } = setup();
    await rendered;

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: /Log out$/ }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "the Cancel button",
      () =>
        userEvent.setup().press(screen.getByRole("button", { name: "Cancel" })),
    ],
    ["the backdrop", pressPopupBackdrop],
    ["the Android back button", requestModalClose],
  ])("cancels from %s", async (_how, dismiss) => {
    const { rendered, onCancel } = setup();
    await rendered;

    await dismiss();

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows progress and cannot be dismissed while logging out", async () => {
    const { rendered, onConfirm, onCancel } = setup({ isPending: true });
    await rendered;

    expect(
      screen.getByRole("button", { name: /Logging out…$/ }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await pressPopupBackdrop();
    await requestModalClose();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: /Logging out…$/ }));

    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
