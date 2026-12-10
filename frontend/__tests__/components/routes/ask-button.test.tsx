import { fireEvent, render, screen } from "@testing-library/react-native";

import { AskButton } from "@/components/routes/ask-button";
import { materialGlyph } from "./routes.helpers";

describe("AskButton", () => {
  it("asks AI by default", async () => {
    const onPress = jest.fn();
    await render(<AskButton onPress={onPress} className="mt-2" />);

    const button = screen.getByRole("button", { name: /Ask AI for places/ });
    expect(button).toBeEnabled();
    expect(button).not.toBeBusy();
    expect(button.props.className).toContain("mt-2");
    expect(button.props.className).not.toContain("opacity-45");
    expect(screen.getByText(materialGlyph("auto-awesome"))).toBeOnTheScreen();

    await fireEvent.press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("asks to pick interests in the pick variant", async () => {
    await render(<AskButton onPress={jest.fn()} variant="pick" />);

    expect(
      screen.getByRole("button", { name: /Pick interests/ }),
    ).toBeEnabled();
    expect(screen.getByText(materialGlyph("tune"))).toBeOnTheScreen();
  });

  it("shows a busy spinner while asking", async () => {
    const onPress = jest.fn();
    await render(<AskButton onPress={onPress} isAsking />);

    const button = screen.getByRole("button", { name: /Finding places…/ });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(
      screen.queryByText(materialGlyph("auto-awesome")),
    ).not.toBeOnTheScreen();

    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(["ask", "pick"] as const)(
    "is dimmed and disabled on a full route (%s variant)",
    async (variant) => {
      await render(<AskButton onPress={jest.fn()} variant={variant} isFull />);

      const button = screen.getByRole("button", {
        name: /Route is full · 10 stops/,
      });
      expect(button).toBeDisabled();
      expect(button.props.className).toContain("opacity-45");
      expect(
        screen.getByText(materialGlyph("auto-awesome")),
      ).toBeOnTheScreen();
    },
  );

  it("shows asking over full without dimming", async () => {
    await render(<AskButton onPress={jest.fn()} isAsking isFull />);

    const button = screen.getByRole("button", { name: /Finding places…/ });
    expect(button.props.className).not.toContain("opacity-45");
  });
});
