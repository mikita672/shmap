import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { BackHandler, DeviceEventEmitter } from "react-native";

import ChatsScreen from "@/app/(tabs)/chats";
import { getChats, getUnreadChatCount } from "@/lib/api/chats";
import { getMe } from "@/lib/api/users";
import {
  axiosResponse,
  makeDirectChatSummary,
  makeGroupChatSummary,
  makeProfile,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/users");
// ChatsList passes a new callback to useRefreshOnFocus on every render and relies on the React
// Compiler (not enabled under babel-jest) to keep it stable; with the real hook each re-render
// would refetch. The hook and the list's focus refresh are tested on their own.
jest.mock("@/hooks/useRefreshOnFocus", () => ({
  useRefreshOnFocus: jest.fn(),
}));

beforeEach(() => {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest
    .mocked(getUnreadChatCount)
    .mockResolvedValue(axiosResponse({ count: 0 }));
  jest
    .mocked(getChats)
    .mockResolvedValue(
      axiosResponse([
        makeDirectChatSummary(),
        makeGroupChatSummary({ name: "Weekend crew" }),
      ]),
    );
});

function pressHardwareBack() {
  return act(() => {
    DeviceEventEmitter.emit("hardwareBackPress");
  });
}

describe("ChatsScreen", () => {
  it("shows the chats with a title bar", async () => {
    await renderWithProviders(<ChatsScreen />);

    expect(screen.getByRole("heading", { name: "Chats" })).toBeOnTheScreen();
    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
  });

  it("starts a new group from the title bar", async () => {
    await renderWithProviders(<ChatsScreen />);
    await screen.findByText("Anna Nowak");

    await fireEvent.press(screen.getByRole("button", { name: "New group" }));

    expect(router.push).toHaveBeenCalledWith("/new-group");
  });

  it("filters chats while searching and closes the search with the back button", async () => {
    await renderWithProviders(<ChatsScreen />);
    await screen.findByText("Anna Nowak");

    await fireEvent.press(screen.getByRole("button", { name: "Search chats" }));
    await fireEvent.changeText(
      screen.getByPlaceholderText("Search chats"),
      "weekend",
    );

    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close search" }));

    expect(screen.getByRole("heading", { name: "Chats" })).toBeOnTheScreen();
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
  });

  it("closes the search on the hardware back press instead of leaving", async () => {
    const exitApp = jest
      .spyOn(BackHandler, "exitApp")
      .mockImplementation(() => {});
    await renderWithProviders(<ChatsScreen />);
    await screen.findByText("Anna Nowak");

    await fireEvent.press(screen.getByRole("button", { name: "Search chats" }));
    await fireEvent.changeText(
      screen.getByPlaceholderText("Search chats"),
      "weekend",
    );
    await pressHardwareBack();

    expect(exitApp).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText("Search chats")).not.toBeOnTheScreen();
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();

    // Without a search open the screen no longer handles the back press.
    await pressHardwareBack();
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it("stops handling the back press when it unmounts mid-search", async () => {
    const exitApp = jest
      .spyOn(BackHandler, "exitApp")
      .mockImplementation(() => {});
    await renderWithProviders(<ChatsScreen />);
    await screen.findByText("Anna Nowak");
    await fireEvent.press(screen.getByRole("button", { name: "Search chats" }));

    await screen.unmount();
    await pressHardwareBack();

    expect(exitApp).toHaveBeenCalledTimes(1);
  });
});
