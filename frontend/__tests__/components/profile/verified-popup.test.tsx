import { screen, userEvent } from "@testing-library/react-native";

import { VerifiedPopup } from "@/components/profile/verified-popup";
import { renderWithProviders } from "@/test/utils";

import { pressPopupBackdrop, requestModalClose } from "../ui/ui.helpers";

describe("VerifiedPopup", () => {
  it("renders nothing while hidden", async () => {
    await renderWithProviders(
      <VerifiedPopup
        visible={false}
        fullName="Anna Nowak"
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByText("Verified account")).not.toBeOnTheScreen();
  });

  it("explains whose account was verified", async () => {
    await renderWithProviders(
      <VerifiedPopup visible fullName="Anna Nowak" onClose={jest.fn()} />,
    );

    expect(screen.getByText("Verified account")).toBeOnTheScreen();
    expect(screen.getByLabelText("Verified account")).toHaveStyle({
      fontSize: 32,
    });
    expect(
      screen.getByText(
        "Shmap confirmed that this account belongs to Anna Nowak",
      ),
    ).toBeOnTheScreen();
  });

  it.each([
    [
      "the Close button",
      () =>
        userEvent.setup().press(screen.getByRole("button", { name: "Close" })),
    ],
    ["the backdrop", pressPopupBackdrop],
    ["the Android back button", requestModalClose],
  ])("closes from %s", async (_how, dismiss) => {
    const onClose = jest.fn();
    await renderWithProviders(
      <VerifiedPopup visible fullName="Anna Nowak" onClose={onClose} />,
    );

    await dismiss();

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
