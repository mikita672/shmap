import { fireEvent, screen } from "@testing-library/react-native";

import { ChatsTopBar } from "@/components/chats/chats-top-bar";
import { renderWithProviders } from "@/test/utils";

describe("ChatsTopBar", () => {
  it("shows the title with search and new-group buttons", async () => {
    const onSearchQueryChange = jest.fn();
    const onNewGroup = jest.fn();
    await renderWithProviders(
      <ChatsTopBar
        searchQuery={null}
        onSearchQueryChange={onSearchQueryChange}
        onNewGroup={onNewGroup}
      />,
    );

    expect(screen.getByRole("heading", { name: "Chats" })).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Search chats")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Search chats" }));
    expect(onSearchQueryChange).toHaveBeenCalledWith("");

    await fireEvent.press(screen.getByRole("button", { name: "New group" }));
    expect(onNewGroup).toHaveBeenCalledTimes(1);
  });

  it("disables the new-group button without a handler", async () => {
    await renderWithProviders(
      <ChatsTopBar searchQuery={null} onSearchQueryChange={jest.fn()} />,
    );

    expect(screen.getByRole("button", { name: "New group" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Search chats" })).toBeEnabled();
  });

  it("shows a focused search box while searching", async () => {
    const onSearchQueryChange = jest.fn();
    await renderWithProviders(
      <ChatsTopBar
        searchQuery="ann"
        onSearchQueryChange={onSearchQueryChange}
      />,
    );

    const input = screen.getByPlaceholderText("Search chats");
    expect(input).toHaveDisplayValue("ann");
    expect(input).toHaveProp("autoFocus", true);
    expect(
      screen.queryByRole("heading", { name: "Chats" }),
    ).not.toBeOnTheScreen();

    await fireEvent.changeText(input, "anna");
    expect(onSearchQueryChange).toHaveBeenCalledWith("anna");

    await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
    expect(onSearchQueryChange).toHaveBeenLastCalledWith(null);
  });
});
