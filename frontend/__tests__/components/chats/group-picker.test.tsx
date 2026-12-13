import { fireEvent, screen } from "@testing-library/react-native";

import {
  GroupPicker,
  type GroupPickerProps,
} from "@/components/chats/group-picker";
import { getChats } from "@/lib/api/chats";
import {
  axiosError,
  axiosResponse,
  makeDirectChatSummary,
  makeGroupChatSummary,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { isSpinnerShown } from "./chats.helpers";

jest.mock("@/lib/api/chats");

const weekend = makeGroupChatSummary({
  id: 51,
  name: "Weekend crew",
  memberIds: [3, 4],
});
const withAnna = makeGroupChatSummary({
  id: 52,
  name: "Book club",
  memberIds: [2, 3, 4],
});
const direct = makeDirectChatSummary({ id: 50 });

function renderPicker(props: Partial<GroupPickerProps> = {}) {
  return renderWithProviders(
    <GroupPicker
      friendId={2}
      friendName="Anna"
      selectedId={null}
      onSelect={jest.fn()}
      onNewGroup={jest.fn()}
      {...props}
    />,
  );
}

beforeEach(() => {
  jest
    .mocked(getChats)
    .mockResolvedValue(axiosResponse([direct, weekend, withAnna]));
});

describe("GroupPicker", () => {
  it("shows a spinner while chats load", async () => {
    jest.mocked(getChats).mockReturnValue(new Promise(() => {}));
    await renderPicker();

    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getChats)
      .mockRejectedValueOnce(axiosError(500, { message: "Groups are down" }));
    await renderPicker();

    expect(await screen.findByText("Groups are down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
    expect(getChats).toHaveBeenCalledTimes(2);
  });

  it("offers to create a group when there are none", async () => {
    jest.mocked(getChats).mockResolvedValue(axiosResponse([direct]));
    const onNewGroup = jest.fn();
    await renderPicker({ onNewGroup });

    expect(await screen.findByText("No groups yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Create a group with Anna to plan a route together"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /New group/ }));
    expect(onNewGroup).toHaveBeenCalledTimes(1);
  });

  it("lists only groups, marking those the friend is already in", async () => {
    const onSelect = jest.fn();
    await renderPicker({ onSelect });

    expect(await screen.findByText("Groups · 2")).toBeOnTheScreen();
    const weekendRow = screen.getByRole("checkbox", { name: /Weekend crew/ });
    expect(weekendRow).not.toBeChecked();
    expect(screen.getByText("3 members")).toBeOnTheScreen();

    const memberRow = screen.getByRole("checkbox", { name: /Book club/ });
    expect(memberRow).toBeChecked();
    expect(memberRow).toBeDisabled();
    expect(screen.getByText("Already in the group")).toBeOnTheScreen();

    await fireEvent.press(weekendRow);
    expect(onSelect).toHaveBeenCalledWith(51);

    await fireEvent.press(memberRow);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("unselects the selected group on a second press", async () => {
    const onSelect = jest.fn();
    await renderPicker({ onSelect, selectedId: 51 });

    const row = await screen.findByRole("checkbox", { name: /Weekend crew/ });
    expect(row).toBeChecked();

    await fireEvent.press(row);
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("filters groups by name", async () => {
    await renderPicker();

    await fireEvent.changeText(
      await screen.findByPlaceholderText("Search groups"),
      "book",
    );
    expect(screen.getByText("Book club")).toBeOnTheScreen();
    expect(screen.queryByText("Weekend crew")).not.toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Search groups"),
      "zzz",
    );
    expect(screen.getByText("No groups found")).toBeOnTheScreen();
    expect(screen.getByText("Groups · 2")).toBeOnTheScreen();
  });
});
