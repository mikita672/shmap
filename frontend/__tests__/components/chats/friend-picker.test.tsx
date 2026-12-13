import { fireEvent, screen } from "@testing-library/react-native";

import { FriendPicker } from "@/components/chats/friend-picker";
import { getFriends } from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeFriend,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { isSpinnerShown } from "./chats.helpers";

jest.mock("@/lib/api/friends");

const anna = makeFriend({
  user: makeUser({ id: 2, avatarUrl: "https://cdn.shmap.test/anna.jpg" }),
});
const ola = makeFriend({
  user: makeUser({
    id: 3,
    username: "ola",
    firstName: "Ola",
    lastName: "Wiśniewska",
  }),
});
const noName = makeFriend({
  user: makeUser({ id: 4, username: "kuba", firstName: " ", lastName: "" }),
});

beforeEach(() => {
  jest.mocked(getFriends).mockResolvedValue(axiosResponse([anna, ola, noName]));
});

describe("FriendPicker", () => {
  it("shows a spinner while friends load", async () => {
    jest.mocked(getFriends).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(
      <FriendPicker selectedIds={new Set()} onToggle={jest.fn()} />,
    );

    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getFriends)
      .mockRejectedValueOnce(axiosError(500, { message: "Friends are down" }));
    await renderWithProviders(
      <FriendPicker selectedIds={new Set()} onToggle={jest.fn()} />,
    );

    expect(await screen.findByText("Friends are down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
    expect(getFriends).toHaveBeenCalledTimes(2);
  });

  it("lists friends as checkboxes and toggles them", async () => {
    const onToggle = jest.fn();
    await renderWithProviders(
      <FriendPicker selectedIds={new Set()} onToggle={onToggle} />,
    );

    expect(await screen.findByText("Friends · 3")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(screen.getByText("Ola Wiśniewska")).toBeOnTheScreen();
    expect(screen.queryByText(/selected/)).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /^Remove/ }),
    ).not.toBeOnTheScreen();

    const row = screen.getByRole("checkbox", { name: /Ola Wiśniewska/ });
    expect(row).not.toBeChecked();
    await fireEvent.press(row);
    expect(onToggle).toHaveBeenCalledWith(3);
  });

  it("shows chips for the selected friends that remove them on press", async () => {
    const onToggle = jest.fn();
    await renderWithProviders(
      <FriendPicker selectedIds={new Set([3, 4, 99])} onToggle={onToggle} />,
    );

    expect(await screen.findByText("2 selected")).toBeOnTheScreen();
    expect(
      screen.getByRole("checkbox", { name: /Ola Wiśniewska/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Anna Nowak/ }),
    ).not.toBeChecked();
    // A friend with a blank first name is shown by username in the chip.
    expect(
      screen.getByRole("button", { name: "Remove kuba" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Remove Ola" }));
    expect(onToggle).toHaveBeenCalledWith(3);
  });

  it("shows existing members as already in the group and not selectable", async () => {
    const onToggle = jest.fn();
    await renderWithProviders(
      <FriendPicker
        selectedIds={new Set()}
        onToggle={onToggle}
        members={new Set([1, 2])}
      />,
    );

    const member = await screen.findByRole("checkbox", { name: /Anna Nowak/ });
    expect(member).toBeChecked();
    expect(member).toBeDisabled();
    expect(screen.getByText("Already in the group")).toBeOnTheScreen();
    expect(screen.queryByText("@anna")).not.toBeOnTheScreen();

    await fireEvent.press(member);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("filters friends by the trimmed search text", async () => {
    await renderWithProviders(
      <FriendPicker selectedIds={new Set()} onToggle={jest.fn()} />,
    );

    await fireEvent.changeText(
      await screen.findByPlaceholderText("Search friends"),
      "  ola ",
    );

    expect(screen.getByText("Ola Wiśniewska")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(screen.getByText("Friends · 3")).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Search friends"),
      "zzz",
    );
    expect(screen.getByText("No friends found")).toBeOnTheScreen();
  });

  it("says so when there are no friends yet", async () => {
    jest.mocked(getFriends).mockResolvedValue(axiosResponse([]));
    await renderWithProviders(
      <FriendPicker selectedIds={new Set()} onToggle={jest.fn()} />,
    );

    expect(await screen.findByText("No friends yet")).toBeOnTheScreen();
    expect(screen.getByText("Friends · 0")).toBeOnTheScreen();
  });
});
