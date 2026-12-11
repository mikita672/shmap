import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "sonner-native";

import AddToGroupScreen from "@/app/add-to-group/[userId]";
import { addChatMembers, getChats } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeDirectChatSummary,
  makeFriend,
  makeGroupChatSummary,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  isSpinnerShown,
  settleAsyncWork,
} from "../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");

const anna = makeUser({ id: 2 });
const weekend = makeGroupChatSummary({
  id: 51,
  name: "Weekend crew",
  memberIds: [3, 4],
});
const added = makeChat({
  id: 51,
  type: "GROUP",
  name: "Weekend crew",
  members: [anna],
});

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2" });
  jest
    .mocked(getFriends)
    .mockResolvedValue(axiosResponse([makeFriend({ user: anna })]));
  jest
    .mocked(getChats)
    .mockResolvedValue(
      axiosResponse([makeDirectChatSummary({ id: 50 }), weekend]),
    );
});

async function selectWeekend() {
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: /Weekend crew/ }),
  );
}

describe("AddToGroupScreen", () => {
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("shows a spinner while friends load", async () => {
    jest.mocked(getFriends).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<AddToGroupScreen />);

    expect(
      screen.getByRole("heading", { name: "Add to a group" }),
    ).toBeOnTheScreen();
    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getFriends)
      .mockRejectedValueOnce(axiosError(500, { message: "Friends are down" }));
    await renderWithProviders(<AddToGroupScreen />);

    expect(await screen.findByText("Friends are down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { name: "Add Anna to a group" }),
    ).toBeOnTheScreen();
  });

  it("explains that only friends can be added", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "9" });
    await renderWithProviders(<AddToGroupScreen />);

    expect(
      await screen.findByText("You can only add friends to a group"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("This person isn't in your friends list anymore."),
    ).toBeOnTheScreen();
  });

  it("starts a new group with the friend when there are no groups", async () => {
    jest
      .mocked(getChats)
      .mockResolvedValue(axiosResponse([makeDirectChatSummary({ id: 50 })]));
    await renderWithProviders(<AddToGroupScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /New group/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/new-group",
      params: { memberIds: "[2]" },
    });
    expect(screen.queryByRole("button", { name: "Add" })).not.toBeOnTheScreen();
  });

  it("adds the friend to the picked group and confirms it", async () => {
    let finish: () => void = () => {};
    jest.mocked(addChatMembers).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve(axiosResponse(added));
      }) as ReturnType<typeof addChatMembers>,
    );
    await renderWithProviders(<AddToGroupScreen />);

    expect(await screen.findByRole("button", { name: "Add" })).toBeDisabled();
    await selectWeekend();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    expect(addChatMembers).toHaveBeenCalledWith(51, [2]);
    expect(
      await screen.findByRole("button", { name: "Adding…" }),
    ).toBeDisabled();

    await act(async () => finish());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith(
      "Anna was added to Weekend crew",
    );
  });

  it("does not confirm a chat that is not a group", async () => {
    jest
      .mocked(addChatMembers)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51 })));
    await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("does not confirm when the friend left the friends list meanwhile", async () => {
    let finish: () => void = () => {};
    jest.mocked(addChatMembers).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve(axiosResponse(added));
      }) as ReturnType<typeof addChatMembers>,
    );
    const { queryClient } = await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    await act(async () => {
      queryClient.setQueryData(["friends"], []);
    });
    expect(
      await screen.findByText("You can only add friends to a group"),
    ).toBeOnTheScreen();
    await act(async () => finish());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("clears the selection when the friend is already in the group by the time Add is pressed", async () => {
    const { queryClient } = await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await act(async () => {
      queryClient.setQueryData(
        ["chats"],
        [
          makeDirectChatSummary({ id: 50 }),
          { ...weekend, memberIds: [2, 3, 4] },
        ],
      );
    });
    expect(await screen.findByText("Already in the group")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    expect(addChatMembers).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  });

  it("still adds when the picked group dropped out of the list", async () => {
    jest.mocked(addChatMembers).mockResolvedValue(axiosResponse(added));
    const { queryClient } = await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await act(async () => {
      queryClient.setQueryData(
        ["chats"],
        [
          makeDirectChatSummary({ id: 50 }),
          makeGroupChatSummary({ id: 52, name: "Book club" }),
        ],
      );
    });
    expect(await screen.findByText("Book club")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    expect(addChatMembers).toHaveBeenCalledWith(51, [2]);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("clears the selection when the group no longer exists", async () => {
    jest
      .mocked(addChatMembers)
      .mockRejectedValue(
        axiosError(404, { code: "CHAT_NOT_FOUND", message: "Chat not found" }),
      );
    await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Chat not found"),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add" })).toBeDisabled(),
    );
  });

  it("keeps the selection after other errors", async () => {
    jest
      .mocked(addChatMembers)
      .mockRejectedValue(axiosError(500, { message: "Try again" }));
    await renderWithProviders(<AddToGroupScreen />);

    await selectWeekend();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again"));
    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();
  });
});
