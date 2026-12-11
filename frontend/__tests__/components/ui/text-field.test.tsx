import { screen, userEvent } from "@testing-library/react-native";

import { TextField } from "@/components/ui/text-field";
import { renderWithProviders } from "@/test/utils";

describe("TextField", () => {
  it("shows the label and uses it to name the input", async () => {
    const onChangeText = jest.fn();
    await renderWithProviders(
      <TextField label="First name" onChangeText={onChangeText} />,
    );

    expect(screen.getByText("First name")).toBeOnTheScreen();
    const input = screen.getByLabelText("First name");
    expect(input).toHaveProp("aria-invalid", false);
    expect(input).toHaveProp("textAlignVertical", "center");

    await userEvent.setup().type(input, "Jan");
    expect(onChangeText).toHaveBeenLastCalledWith("Jan");
  });

  it("aligns multiline text to the top", async () => {
    await renderWithProviders(<TextField label="Bio" multiline />);

    const input = screen.getByLabelText("Bio");
    expect(input).toHaveProp("multiline", true);
    expect(input).toHaveProp("textAlignVertical", "top");
  });

  it("shows an error and marks the input invalid", async () => {
    await renderWithProviders(
      <TextField label="Username" error="Username is taken" />,
    );

    expect(screen.getByLabelText("Username")).toHaveProp("aria-invalid", true);
    expect(screen.getByText("Username is taken")).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    );
    expect(screen.queryByText(/\/\d+$/)).not.toBeOnTheScreen();
  });

  it("shows nothing below the input without an error or counter", async () => {
    await renderWithProviders(<TextField label="Username" showCount />);

    expect(screen.queryAllByText(/./)).toEqual([screen.getByText("Username")]);
  });

  it.each([
    ["abc", "3/40"],
    [undefined, "0/40"],
  ])(
    "counts the characters of %p against maxLength",
    async (value, counter) => {
      await renderWithProviders(
        <TextField
          label="Bio"
          value={value}
          maxLength={40}
          showCount
          multiline
        />,
      );

      expect(screen.getByText(counter)).toBeOnTheScreen();
      expect(screen.getByLabelText("Bio")).toHaveProp("maxLength", 40);
    },
  );

  it("does not count without showCount", async () => {
    await renderWithProviders(
      <TextField label="Bio" value="abc" maxLength={40} />,
    );

    expect(screen.queryByText("3/40")).not.toBeOnTheScreen();
  });

  it("shows the error and the counter together", async () => {
    await renderWithProviders(
      <TextField
        label="Bio"
        value="ab"
        maxLength={5}
        showCount
        error="Too long"
      />,
    );

    expect(screen.getByText("Too long")).toBeOnTheScreen();
    expect(screen.getByText("2/5")).toBeOnTheScreen();
  });
});
