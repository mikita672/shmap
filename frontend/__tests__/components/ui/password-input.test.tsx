import { screen, userEvent } from "@testing-library/react-native";

import { PasswordInput } from "@/components/ui/password-input";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("PasswordInput", () => {
  it("hides the password by default", async () => {
    await renderWithProviders(<PasswordInput placeholder="Password" />);

    const input = screen.getByPlaceholderText("Password");
    expect(input).toHaveProp("secureTextEntry", true);
    expect(input).toHaveProp("autoCapitalize", "none");
    expect(input).toHaveProp("autoCorrect", false);
    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("visibility"))).toBeOnTheScreen();
  });

  it("toggles between showing and hiding the password", async () => {
    await renderWithProviders(<PasswordInput placeholder="Password" />);
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Show password" }));

    expect(screen.getByPlaceholderText("Password")).toHaveProp(
      "secureTextEntry",
      false,
    );
    expect(screen.getByText(materialGlyph("visibility-off"))).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Hide password" }));

    expect(screen.getByPlaceholderText("Password")).toHaveProp(
      "secureTextEntry",
      true,
    );
    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toBeOnTheScreen();
  });

  it("passes typing and other input props through", async () => {
    const onChangeText = jest.fn();
    await renderWithProviders(
      <PasswordInput
        placeholder="Password"
        onChangeText={onChangeText}
        textContentType="password"
      />,
    );

    await userEvent
      .setup()
      .type(screen.getByPlaceholderText("Password"), "s3cret");

    expect(onChangeText).toHaveBeenLastCalledWith("s3cret");
    expect(screen.getByPlaceholderText("Password")).toHaveProp(
      "textContentType",
      "password",
    );
  });

  it("shows an error below the field and marks the input invalid", async () => {
    await renderWithProviders(
      <PasswordInput placeholder="Password" error="Password is too short" />,
    );

    const input = screen.getByPlaceholderText("Password");
    expect(input).toHaveProp("aria-invalid", true);
    expect(input.props.className).toContain("border-destructive");
    expect(screen.getByText("Password is too short")).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    );
  });

  it.each([undefined, ""])("shows no error for %p", async (error) => {
    await renderWithProviders(
      <PasswordInput
        placeholder="Password"
        error={error}
        containerClassName="mt-4"
      />,
    );

    const input = screen.getByPlaceholderText("Password");
    expect(input).toHaveProp("aria-invalid", false);
    expect(input.props.className).not.toContain("border-destructive");
    // The only text left is the visibility icon glyph.
    expect(screen.queryAllByText(/./)).toEqual([
      screen.getByText(materialGlyph("visibility")),
    ]);
  });
});
