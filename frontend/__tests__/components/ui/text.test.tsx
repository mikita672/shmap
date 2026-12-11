import { Text as NativeText } from "react-native";
import { screen } from "@testing-library/react-native";

import { Text, TextClassContext } from "@/components/ui/text";
import { renderWithProviders } from "@/test/utils";

describe("Text", () => {
  it("renders plain body text without a role", async () => {
    await renderWithProviders(<Text>Hello</Text>);

    const text = screen.getByText("Hello");
    expect(text.props.role).toBeUndefined();
    expect(text.props.className).toContain("text-foreground text-base");
  });

  it.each([
    ["h1", "1"],
    ["h2", "2"],
    ["h3", "3"],
    ["h4", "4"],
  ] as const)(
    "announces the %s variant as a level-%s heading",
    async (variant, level) => {
      await renderWithProviders(<Text variant={variant}>Title</Text>);

      expect(screen.getByRole("heading", { name: "Title" })).toHaveProp(
        "aria-level",
        level,
      );
    },
  );

  it.each([
    "p",
    "blockquote",
    "code",
    "lead",
    "large",
    "small",
    "muted",
  ] as const)("gives the %s variant no role on native", async (variant) => {
    await renderWithProviders(<Text variant={variant}>Body</Text>);

    expect(screen.getByText("Body").props.role).toBeUndefined();
    expect(screen.queryByRole("heading")).not.toBeOnTheScreen();
  });

  it("falls back to the base style for a null variant", async () => {
    await renderWithProviders(<Text variant={null}>Body</Text>);

    const text = screen.getByText("Body");
    expect(text.props.role).toBeUndefined();
    expect(text.props["aria-level"]).toBeUndefined();
  });

  it("adds the text class from TextClassContext, then the own className", async () => {
    await renderWithProviders(
      <TextClassContext.Provider value="text-white text-sm">
        <Text className="text-lg">Label</Text>
      </TextClassContext.Provider>,
    );

    const className: string = screen.getByText("Label").props.className;
    expect(className).toContain("text-white");
    expect(className).toContain("text-lg");
    expect(className).not.toContain("text-sm");
  });

  it("passes its props to the child with asChild", async () => {
    await renderWithProviders(
      <Text asChild variant="h2">
        <NativeText testID="child">Child title</NativeText>
      </Text>,
    );

    const heading = screen.getByRole("heading", { name: "Child title" });
    expect(heading).toBe(screen.getByTestId("child"));
    expect(heading).toHaveProp("aria-level", "2");
  });
});
