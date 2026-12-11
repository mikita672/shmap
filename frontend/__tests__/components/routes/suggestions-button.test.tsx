import { fireEvent, render, screen } from "@testing-library/react-native";

import { SuggestionsButton } from "@/components/routes/suggestions-button";

describe("SuggestionsButton", () => {
  it.each([
    [undefined, "Suggestions"],
    [0, "Suggestions"],
    [4, "Suggestions · 4"],
  ])("with count %p shows %p", async (count, label) => {
    await render(<SuggestionsButton onPress={jest.fn()} count={count} />);

    expect(screen.getByRole("button")).toBeOnTheScreen();
    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it("calls onPress", async () => {
    const onPress = jest.fn();
    await render(<SuggestionsButton onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: /Suggestions/ }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
