import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { ChatHeader } from "@/components/chats/chat-header";
import { makeChat, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { imageUris, materialGlyph } from "./chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const anna = makeUser({ avatarUrl: "https://cdn.shmap.test/anna.jpg" });

describe("ChatHeader", () => {
  it("shows only the back button until the chat is loaded", async () => {
    await renderWithProviders(<ChatHeader />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("button", { name: "Chat options" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the other person of a direct chat and opens their profile and options", async () => {
    const onPress = jest.fn();
    const onMore = jest.fn();
    await renderWithProviders(
      <ChatHeader
        chat={makeChat({ members: [anna] })}
        onPress={onPress}
        onMore={onMore}
      />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);

    await fireEvent.press(screen.getByRole("button", { name: /Anna Nowak/ }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: "Chat options" }));
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it("shows empty title and subtitle for a direct chat without the other member", async () => {
    await renderWithProviders(<ChatHeader chat={makeChat({ members: [] })} />);

    expect(screen.queryByText(/@/)).not.toBeOnTheScreen();
    expect(imageUris()).toEqual([]);
    expect(screen.getByRole("button", { name: "Chat options" })).toBeDisabled();
  });

  it("shows a group with its member count, not pressable without handlers", async () => {
    await renderWithProviders(
      <ChatHeader
        chat={makeChat({
          type: "GROUP",
          name: "Weekend crew",
          members: [anna, makeUser({ id: 3, username: "ola" })],
        })}
      />,
    );

    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.getByText("3 members")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("groups"))).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Weekend crew/ }),
    ).not.toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Chat options" })).toBeDisabled();
  });
});
