import { fireEvent, screen } from "@testing-library/react-native";

import { ScrollToBottomButton } from "@/components/chats/scroll-to-bottom-button";
import { renderWithProviders } from "@/test/utils";

describe("ScrollToBottomButton", () => {
  it("renders nothing pressable while hidden", async () => {
    await renderWithProviders(
      <ScrollToBottomButton visible={false} badge={3} onPress={jest.fn()} />,
    );

    expect(
      screen.queryByRole("button", { name: "Scroll to the newest message" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the button with the number of new messages and scrolls on press", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <ScrollToBottomButton visible badge={3} onPress={onPress} />,
    );

    const button = screen.getByRole("button", {
      name: "Scroll to the newest message",
    });
    expect(screen.getByText("3")).toBeOnTheScreen();

    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("hides the badge when there are no new messages", async () => {
    await renderWithProviders(
      <ScrollToBottomButton visible badge={0} onPress={jest.fn()} />,
    );

    expect(
      screen.getByRole("button", { name: "Scroll to the newest message" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("0")).not.toBeOnTheScreen();
  });
});
