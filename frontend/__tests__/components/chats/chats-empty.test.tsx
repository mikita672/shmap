import { fireEvent, screen } from "@testing-library/react-native";

import { ChatsEmpty } from "@/components/chats/chats-empty";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, materialGlyph } from "./chats.helpers";

describe("ChatsEmpty", () => {
  it("shows the default empty-chats copy with a disabled action when there is no handler", async () => {
    await renderWithProviders(<ChatsEmpty />);

    expect(screen.getByText("No chats yet")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Message a friend from their profile, or start a group to plan a route together",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("group-add"))).toBeOnTheScreen();
    const action = screen.getByRole("button", { name: /New group/ });
    expect(action).toBeDisabled();
    expect(hostsWithClass("opacity-50")).toHaveLength(1);
  });

  it("shows custom copy and runs the action", async () => {
    const onAction = jest.fn();
    await renderWithProviders(
      <ChatsEmpty
        title="No one to send to yet"
        description="Add friends to share places with them"
        actionLabel="Add friends"
        actionIcon="person-add"
        onAction={onAction}
      />,
    );

    expect(screen.getByText("No one to send to yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Add friends to share places with them"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("person-add"))).toBeOnTheScreen();
    expect(hostsWithClass("opacity-50")).toHaveLength(0);

    const action = screen.getByRole("button", { name: /Add friends/ });
    expect(action).toBeEnabled();
    await fireEvent.press(action);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
