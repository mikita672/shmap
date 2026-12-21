import { screen, userEvent } from "@testing-library/react-native";

import { Popup } from "@/components/ui/popup";
import { Text } from "@/components/ui/text";
import { renderWithProviders } from "@/test/utils";

import { getHost, pressPopupBackdrop, requestModalClose } from "./ui.helpers";

describe("Popup", () => {
  it("renders nothing while hidden", async () => {
    await renderWithProviders(
      <Popup visible={false} onClose={jest.fn()}>
        <Text>Card content</Text>
      </Popup>,
    );

    expect(screen.queryByText("Card content")).not.toBeOnTheScreen();
  });

  it("shows its content in a transparent, fading modal", async () => {
    await renderWithProviders(
      <Popup visible onClose={jest.fn()}>
        <Text>Card content</Text>
      </Popup>,
    );

    expect(screen.getByText("Card content")).toBeOnTheScreen();
    const modal = getHost("Modal");
    expect(modal).toHaveProp("transparent", true);
    expect(modal).toHaveProp("animationType", "fade");
    expect(modal).toHaveProp("statusBarTranslucent", true);
    expect(modal).toHaveProp("navigationBarTranslucent", true);
  });

  it("marks the card as modal for screen readers", async () => {
    await renderWithProviders(
      <Popup visible onClose={jest.fn()} className="gap-4">
        <Text>Card content</Text>
      </Popup>,
    );

    const card = screen.getByText("Card content").parent;
    expect(card).toHaveProp("accessibilityViewIsModal", true);
    expect(card?.props.className).toContain("gap-4");
  });

  it("closes when the backdrop is pressed", async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <Popup visible onClose={onClose}>
        <Text>Card content</Text>
      </Popup>,
    );

    await pressPopupBackdrop();

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on the Android back button", async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <Popup visible onClose={onClose}>
        <Text>Card content</Text>
      </Popup>,
    );

    await requestModalClose();

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the backdrop out of the accessibility tree", async () => {
    await renderWithProviders(
      <Popup visible onClose={jest.fn()}>
        <Text>Card content</Text>
      </Popup>,
    );

    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("puts its testID on the card and a -backdrop one on the backdrop", async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <Popup visible onClose={onClose} testID="friend-menu">
        <Text>Card content</Text>
      </Popup>,
    );

    expect(screen.getByTestId("friend-menu")).toHaveTextContent("Card content");
    await userEvent.setup().press(screen.getByTestId("friend-menu-backdrop"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
