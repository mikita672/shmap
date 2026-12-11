import { fireEvent, screen } from "@testing-library/react-native";

import { ChatRow } from "@/components/chats/chat-row";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, imageUris, materialGlyph } from "./chats.helpers";

describe("ChatRow", () => {
  it("shows a direct chat with avatar, time, preview and unread badge", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <ChatRow
        name="Anna Nowak"
        preview="See you at 6"
        time="10:00"
        isGroup={false}
        avatarUrl="https://cdn.shmap.test/anna.jpg"
        unreadCount={2}
        onPress={onPress}
      />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("See you at 6")).toBeOnTheScreen();
    expect(screen.getByText("10:00")).toHaveProp(
      "className",
      expect.stringContaining("text-chat-list-unread"),
    );
    expect(screen.getByLabelText("2 unread messages")).toHaveTextContent("2");
    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);
    expect(hostsWithClass("bg-chat-list-divider")).toHaveLength(1);

    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses the singular for one unread message", async () => {
    await renderWithProviders(
      <ChatRow name="Anna" preview="Hi" isGroup={false} unreadCount={1} />,
    );

    expect(screen.getByLabelText("1 unread message")).toBeOnTheScreen();
  });

  it("shows a read group chat without time, badge, divider or press handler", async () => {
    await renderWithProviders(
      <ChatRow
        name="Weekend crew"
        preview="No messages yet"
        isGroup
        divider={false}
      />,
    );

    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("groups"))).toBeOnTheScreen();
    expect(screen.getByText("No messages yet")).toHaveProp(
      "className",
      expect.stringContaining("text-secondary"),
    );
    expect(screen.queryByLabelText(/unread/)).not.toBeOnTheScreen();
    expect(imageUris()).toEqual([]);
    expect(hostsWithClass("bg-chat-list-divider")).toHaveLength(0);
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("shows the time in the muted style when nothing is unread", async () => {
    await renderWithProviders(
      <ChatRow name="Anna" preview="Hi" time="Yesterday" isGroup={false} />,
    );

    expect(screen.getByText("Yesterday")).toHaveProp(
      "className",
      expect.stringContaining("text-secondary"),
    );
  });
});
