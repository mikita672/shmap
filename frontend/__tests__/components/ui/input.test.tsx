import { screen, userEvent } from "@testing-library/react-native";

import { Input } from "@/components/ui/input";
import { renderWithProviders } from "@/test/utils";

describe("Input", () => {
  it("is an editable text input that reports typed text", async () => {
    const onChangeText = jest.fn();
    await renderWithProviders(
      <Input placeholder="Email" onChangeText={onChangeText} />,
    );

    const input = screen.getByPlaceholderText("Email");
    expect(input).toBeEnabled();
    await userEvent.setup().type(input, "jan");

    expect(onChangeText).toHaveBeenLastCalledWith("jan");
  });

  it("shows the value it is given", async () => {
    await renderWithProviders(
      <Input placeholder="Email" value="jan@example.com" />,
    );

    expect(screen.getByPlaceholderText("Email")).toHaveDisplayValue(
      "jan@example.com",
    );
  });

  it("is dimmed and disabled when not editable", async () => {
    await renderWithProviders(<Input placeholder="Email" editable={false} />);

    const input = screen.getByPlaceholderText("Email");
    expect(input).toBeDisabled();
    expect(input.props.className).toContain("opacity-50");
  });

  it("is not dimmed when editable", async () => {
    await renderWithProviders(<Input placeholder="Email" className="mt-2" />);

    const className: string =
      screen.getByPlaceholderText("Email").props.className;
    expect(className).not.toContain("opacity-50");
    expect(className).toContain("mt-2");
  });
});
