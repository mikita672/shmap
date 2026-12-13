import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";
import { toast } from "sonner-native";

import NewGroupDetailsScreen from "@/app/new-group/details";
import { createGroupChat, getChats } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import { getMe } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeFriend,
  makeProfile,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { settleAsyncWork } from "../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/users");

const anna = makeUser({ id: 2 });
const ola = makeUser({
  id: 3,
  username: "ola",
  firstName: "Ola",
  lastName: "Wiśniewska",
});

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ memberIds: "[2,3]" });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile({ id: 1 })));
  jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
  jest
    .mocked(getFriends)
    .mockResolvedValue(
      axiosResponse([makeFriend({ user: anna }), makeFriend({ user: ola })]),
    );
});

// The keyboard-controller mock renders KeyboardAvoidingView as a plain View with its props.
function keyboardAvoidingView() {
  return screen.container.queryAll(
    (node) =>
      typeof node.type === "string" && node.props.behavior !== undefined,
  )[0];
}

describe("NewGroupDetailsScreen", () => {
  // Inside the describe so it runs before the library cleanup: late list and query updates land in act().
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("lists me and the picked friends and needs a name", async () => {
    await renderWithProviders(<NewGroupDetailsScreen />);

    expect(await screen.findByText("Ola Wiśniewska")).toBeOnTheScreen();
    expect(await screen.findByText("Jan Kowalski")).toBeOnTheScreen();
    expect(screen.getByText("you")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Members · 3" }),
    ).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Group name"), "   ");
    expect(screen.getByRole("button", { name: "Create group" })).toBeDisabled();
    await fireEvent(screen.getByLabelText("Group name"), "submitEditing");
    expect(createGroupChat).not.toHaveBeenCalled();
  });

  it("shows me by username when my name is blank, and a placeholder before my profile loads", async () => {
    let answerMe: () => void = () => {};
    jest.mocked(getMe).mockReturnValue(
      new Promise((resolve) => {
        answerMe = () =>
          resolve(
            axiosResponse(makeProfile({ id: 1, firstName: "", lastName: " " })),
          );
      }) as ReturnType<typeof getMe>,
    );
    await renderWithProviders(<NewGroupDetailsScreen />);

    expect(screen.getByText("You")).toBeOnTheScreen();
    await act(async () => answerMe());
    expect(await screen.findByText("jan")).toBeOnTheScreen();
  });

  it("creates the group from the keyboard and opens it", async () => {
    jest
      .mocked(createGroupChat)
      .mockResolvedValue(
        axiosResponse(makeChat({ id: 77, type: "GROUP", name: "Trip" })),
      );
    await renderWithProviders(<NewGroupDetailsScreen />);
    await screen.findByText("Ola Wiśniewska");

    await fireEvent.changeText(screen.getByLabelText("Group name"), "  Trip ");
    await fireEvent(screen.getByLabelText("Group name"), "submitEditing");

    expect(createGroupChat).toHaveBeenCalledWith({
      name: "Trip",
      memberIds: [2, 3],
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]",
        params: { chatId: "77" },
      }),
    );
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
  });

  it("shows the pending label and reports a failure", async () => {
    let fail: () => void = () => {};
    jest.mocked(createGroupChat).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = () => reject(axiosError(500, { message: "Groups are down" }));
      }) as ReturnType<typeof createGroupChat>,
    );
    await renderWithProviders(<NewGroupDetailsScreen />);
    await screen.findByText("Ola Wiśniewska");

    await fireEvent.changeText(screen.getByLabelText("Group name"), "Trip");
    await fireEvent.press(screen.getByRole("button", { name: "Create group" }));

    expect(
      await screen.findByRole("button", { name: "Creating…" }),
    ).toBeDisabled();
    await act(async () => fail());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Groups are down"),
    );
    expect(
      await screen.findByRole("button", { name: "Create group" }),
    ).toBeEnabled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("does not create a group without picked friends", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({});
    await renderWithProviders(<NewGroupDetailsScreen />);
    await screen.findByText("Jan Kowalski");

    await fireEvent.changeText(screen.getByLabelText("Group name"), "Trip");

    expect(screen.getByRole("button", { name: "Create group" })).toBeDisabled();
    expect(
      screen.getByRole("heading", { name: "Members · 1" }),
    ).toBeOnTheScreen();
  });

  it.each([
    ["ios", "padding"],
    ["android", "height"],
  ] as const)("avoids the keyboard on %s with %s", async (os, behavior) => {
    jest.replaceProperty(Platform, "OS", os);
    await renderWithProviders(<NewGroupDetailsScreen />);

    expect(keyboardAvoidingView()).toHaveProp("behavior", behavior);
  });
});
