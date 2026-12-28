import { createRef } from "react";
import type { ViewInstance } from "react-native";
import { screen, userEvent } from "@testing-library/react-native";

import {
  Button,
  buttonTextVariants,
  buttonVariants,
} from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { renderWithProviders } from "@/test/utils";

describe("Button", () => {
  it("is a button that calls onPress", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <Button onPress={onPress}>
        <Text>Save</Text>
      </Button>,
    );

    await userEvent.setup().press(screen.getByRole("button", { name: "Save" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("cannot be pressed while disabled", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <Button disabled onPress={onPress}>
        <Text>Save</Text>
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("forwards its ref to the pressable", async () => {
    const ref = createRef<ViewInstance>();
    await renderWithProviders(
      <Button ref={ref}>
        <Text>Save</Text>
      </Button>,
    );

    expect(ref.current).not.toBeNull();
  });

  it.each([
    [undefined, undefined, "text-primary-foreground"],
    ["destructive", undefined, "text-white"],
    ["outline", undefined, "group-active:text-accent-foreground"],
    ["secondary", undefined, "text-action-foreground"],
    ["ghost", undefined, "group-active:text-accent-foreground"],
    ["link", undefined, "group-active:underline"],
    ["secondary", "xl", "text-xl"],
  ] as const)(
    "gives child text the %s / %s variant text style",
    async (variant, size, expectedClass) => {
      await renderWithProviders(
        <Button variant={variant} size={size}>
          <Text>Label</Text>
        </Button>,
      );

      expect(screen.getByText("Label").props.className).toContain(
        expectedClass,
      );
    },
  );

  it("lets a child's own className override the variant text style", async () => {
    await renderWithProviders(
      <Button variant="destructive">
        <Text className="text-black">Label</Text>
      </Button>,
    );

    const className: string = screen.getByText("Label").props.className;
    expect(className).toContain("text-black");
    expect(className).not.toContain("text-white");
  });

  it.each([
    [{}, ["bg-primary", "h-10"]],
    [{ variant: "destructive" }, ["bg-destructive"]],
    [
      { variant: "secondary", size: "xl" },
      ["bg-action", "h-14", "rounded-full"],
    ],
    [{ size: "icon-xl" }, ["h-14", "w-14"]],
  ] as const)("exports container classes for %p", (props, expected) => {
    const classes = buttonVariants(props);
    for (const name of expected) expect(classes).toContain(name);
  });

  it("exports the text classes used for each variant", () => {
    expect(buttonTextVariants({ variant: "secondary" })).toContain(
      "text-action-foreground",
    );
    expect(buttonTextVariants({ size: "xl" })).toContain("text-xl");
  });
});
