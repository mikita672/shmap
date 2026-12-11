import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { RouteHeader } from "@/components/routes/route-header";
import { materialGlyph } from "./routes.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

function texts() {
  return screen.container
    .queryAll((node) => node.type === "Text")
    .map((node) => [node.props.children].flat().join(""));
}

describe("RouteHeader", () => {
  it("shows the route name, the chat and the options button", async () => {
    const onMore = jest.fn();
    await render(
      <RouteHeader
        name="Old Town walk"
        chatTitle="Anna Nowak"
        onMore={onMore}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Old Town walk" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    // Zero safe-area inset in tests: the header keeps its 8 px minimum + 8 px gap.
    expect(screen.root).toHaveStyle({ top: 16 });

    await fireEvent.press(
      screen.getByRole("button", { name: "Route options" }),
    );

    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it("goes back", async () => {
    await render(<RouteHeader name="Old Town walk" />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("hides an empty chat title and the options button when not given", async () => {
    await render(<RouteHeader name="Old Town walk" chatTitle="" />);

    expect(texts()).toEqual([materialGlyph("arrow-back"), "Old Town walk"]);
    expect(
      screen.queryByRole("button", { name: "Route options" }),
    ).not.toBeOnTheScreen();
  });
});
