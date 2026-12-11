import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import {
  SendTargetPicker,
  type SendTargetPickerProps,
} from "@/components/chats/send-target-picker";
import { getChats } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeDirectChatSummary,
  makeFriend,
  makeGroupChatSummary,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { imageUris, isSpinnerShown, settleAsyncWork } from "./chats.helpers";

jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");

const weekend = makeGroupChatSummary({
  id: 51,
  name: "Weekend crew",
  memberIds: [3, 4],
});
const anna = makeFriend({
  user: makeUser({ id: 2, avatarUrl: "https://cdn.shmap.test/anna.jpg" }),
});
const ola = makeFriend({
  user: makeUser({ id: 3, username: "ola", firstName: "Ola", lastName: "" }),
});

function renderPicker(props: Partial<SendTargetPickerProps> = {}) {
  return renderWithProviders(
    <SendTargetPicker
      selectedKeys={new Set()}
      onToggle={jest.fn()}
      onAddFriends={jest.fn()}
      {...props}
    />,
  );
}

beforeEach(() => {
  jest
    .mocked(getChats)
    .mockResolvedValue(axiosResponse([makeDirectChatSummary(), weekend]));
  jest.mocked(getFriends).mockResolvedValue(axiosResponse([anna, ola]));
});

describe("SendTargetPicker", () => {
  // Inside the describe so it runs before the library cleanup: late query answers land in act().
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("shows a spinner while chats load", async () => {
    jest.mocked(getChats).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderPicker();

    await waitFor(() =>
      expect(queryClient.getQueryState(["friends"])?.status).toBe("success"),
    );

    await settleAsyncWork();
    expect(isSpinnerShown()).toBe(true);
  });

  it("shows a spinner while friends load", async () => {
    jest.mocked(getFriends).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderPicker();

    await waitFor(() =>
      expect(queryClient.getQueryState(["chats"])?.status).toBe("success"),
    );

    await settleAsyncWork();
    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the chats error and retries both lists", async () => {
    jest
      .mocked(getChats)
      .mockRejectedValueOnce(axiosError(500, { message: "Chats are down" }));
    await renderPicker();

    expect(await screen.findByText("Chats are down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
    expect(getChats).toHaveBeenCalledTimes(2);
    expect(getFriends).toHaveBeenCalledTimes(2);
  });

  it("shows the friends error when only friends failed", async () => {
    jest
      .mocked(getFriends)
      .mockRejectedValue(axiosError(500, { message: "Friends are down" }));
    await renderPicker();

    expect(await screen.findByText("Friends are down")).toBeOnTheScreen();
  });

  it("asks to add friends when there is no one to send to", async () => {
    jest
      .mocked(getChats)
      .mockResolvedValue(axiosResponse([makeDirectChatSummary()]));
    jest.mocked(getFriends).mockResolvedValue(axiosResponse([]));
    const onAddFriends = jest.fn();
    await renderPicker({ onAddFriends });

    expect(await screen.findByText("No one to send to yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Add friends to share places with them"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Add friends/ }));
    expect(onAddFriends).toHaveBeenCalledTimes(1);
  });

  it("lists groups and friends in sections and toggles targets", async () => {
    const onToggle = jest.fn();
    await renderPicker({ onToggle, selectedKeys: new Set(["friend-2"]) });

    expect(await screen.findByText("Groups")).toBeOnTheScreen();
    expect(screen.getByText("Friends")).toBeOnTheScreen();
    expect(screen.getByText("3 members")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: /^Ola/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Anna Nowak/ })).toBeChecked();
    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);

    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Weekend crew/ }),
    );
    expect(onToggle).toHaveBeenLastCalledWith({ kind: "group", chatId: 51 });

    await fireEvent.press(screen.getByRole("checkbox", { name: /^Ola/ }));
    expect(onToggle).toHaveBeenLastCalledWith({ kind: "friend", userId: 3 });
  });

  it("hides empty sections and shows a message when nothing matches", async () => {
    await renderPicker();

    await fireEvent.changeText(
      await screen.findByPlaceholderText("Search friends and groups"),
      "weekend",
    );
    expect(screen.getByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.getByText("Groups")).toBeOnTheScreen();
    expect(screen.queryByText("Friends")).not.toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Search friends and groups"),
      "zzz",
    );
    expect(screen.getByText("No friends or groups found")).toBeOnTheScreen();
    expect(screen.queryByText("Groups")).not.toBeOnTheScreen();
  });

  it("shows friends even without any groups", async () => {
    jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
    await renderPicker();

    expect(await screen.findByText("Friends")).toBeOnTheScreen();
    expect(screen.queryByText("Groups")).not.toBeOnTheScreen();
  });
});
