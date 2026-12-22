import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "sonner-native";

import GroupInfoScreen from "@/app/chat/[chatId]/info";
import {
  getChat,
  getChats,
  getUnreadChatCount,
  leaveChat,
} from "@/lib/api/chats";
import { getChatRoutes } from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeProfile,
  makeRouteSummary,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  hostsOfType,
  isSpinnerShown,
  settleAsyncWork,
} from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/routes");
jest.mock("@/lib/api/users");

const me = makeProfile({ id: 1, avatarUrl: "https://cdn.shmap.test/me.jpg" });
const anna = makeUser({ id: 2 });
const ola = makeUser({ id: 3, username: "ola", firstName: "", lastName: " " });
const group = makeChat({
  id: 51,
  type: "GROUP",
  name: "Weekend crew",
  members: [anna, ola],
});

function renderScreen() {
  return renderWithProviders(<GroupInfoScreen />, {
    queryClient: createChatsQueryClient(),
  });
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "51" });
  jest.mocked(getChat).mockResolvedValue(axiosResponse(group));
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([]));
  jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
  jest
    .mocked(getUnreadChatCount)
    .mockResolvedValue(axiosResponse({ count: 0 }));
});

function modalHost() {
  return hostsOfType("Modal")[0];
}

describe("GroupInfoScreen", () => {
  // Inside the describe so it runs before the library cleanup: late query answers land in act().
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("shows a spinner while the chat loads", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(isSpinnerShown()).toBe(true);
    expect(screen.queryByText("Members · 3")).not.toBeOnTheScreen();
    await settleAsyncWork();
    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getChat)
      .mockRejectedValue(axiosError(500, { message: "Chat is down" }));
    await renderScreen();

    expect(await screen.findByText("Chat is down")).toBeOnTheScreen();
    expect(getChat).toHaveBeenCalledTimes(3);

    jest.mocked(getChat).mockResolvedValue(axiosResponse(group));
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
  });

  it("lists me and the other members and opens their profiles", async () => {
    await renderScreen();

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
    expect(screen.getByText("3 members")).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Members · 3" }),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Jan Kowalski")).toBeOnTheScreen();
    expect(screen.getByText("you")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    // A member without a name is shown by username.
    expect(screen.getByRole("button", { name: /^@ola/ })).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Routes in this chat" }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Jan Kowalski/ }));
    expect(router.push).toHaveBeenLastCalledWith("/profile");

    await fireEvent.press(screen.getByRole("button", { name: /Anna Nowak/ }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/user/[username]",
      params: { username: "anna" },
    });
  });

  it("shows me by username when my name is blank", async () => {
    jest
      .mocked(getMe)
      .mockResolvedValue(
        axiosResponse(makeProfile({ firstName: " ", lastName: "" })),
      );
    await renderScreen();

    expect(
      await screen.findByRole("button", { name: /^@jan/ }),
    ).toBeOnTheScreen();
  });

  it("shows a placeholder for me until my profile loads", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("You")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /^You/ }),
    ).not.toBeOnTheScreen();
  });

  it("uses the singular for a group where everyone else left", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(axiosResponse({ ...group, members: [] }));
    await renderScreen();

    expect(await screen.findByText("1 member")).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Members · 1" }),
    ).toBeOnTheScreen();
  });

  it("hides the routes row until the routes load", async () => {
    jest.mocked(getChatRoutes).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("Weekend crew")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Routes in this chat" }),
    ).not.toBeOnTheScreen();
    await settleAsyncWork();
  });

  it("summarizes the chat's routes and opens the list", async () => {
    jest
      .mocked(getChatRoutes)
      .mockResolvedValue(
        axiosResponse([
          makeRouteSummary({ id: 300 }),
          makeRouteSummary({ id: 301, finishedOn: "2026-01-10" }),
        ]),
      );
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Routes in this chat" }),
    );

    expect(screen.getByText("Routes · 2")).toBeOnTheScreen();
    expect(screen.getByText("1 planned · 1 done")).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]/routes",
      params: { chatId: "51" },
    });
  });

  it("opens the add-members screen", async () => {
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Add friends" }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]/add-members",
      params: { chatId: "51" },
    });
  });

  it("shows a generic title and no leave button for a direct chat", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51, members: [anna] })));
    await renderScreen();

    expect(await screen.findByText("Chat info")).toBeOnTheScreen();
    expect(screen.getByText("2 members")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Leave group/ }),
    ).not.toBeOnTheScreen();
  });

  describe("leaving the group", () => {
    it("asks for confirmation and can be cancelled", async () => {
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Leave group/ }),
      );
      expect(screen.getByText("Leave Weekend crew?")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "You'll stop getting its messages. A friend in the group can add you back.",
        ),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("Leave Weekend crew?")).not.toBeOnTheScreen();
      expect(leaveChat).not.toHaveBeenCalled();
    });

    it("closes the confirmation when the popup is dismissed", async () => {
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Leave group/ }),
      );
      await fireEvent(modalHost(), "requestClose");

      expect(screen.queryByText("Leave Weekend crew?")).not.toBeOnTheScreen();
    });

    it("leaves the group and closes the chat screens", async () => {
      let finishLeave: () => void = () => {};
      jest.mocked(leaveChat).mockReturnValue(
        new Promise((resolve) => {
          finishLeave = () => resolve(axiosResponse(undefined));
        }) as ReturnType<typeof leaveChat>,
      );
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Leave group/ }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: /^Leave$|Leave$/ }),
      );

      expect(leaveChat).toHaveBeenCalledWith(51);
      expect(await screen.findByText("Leaving…")).toBeOnTheScreen();

      // While the request runs, the popup cannot be dismissed.
      await fireEvent(modalHost(), "requestClose");
      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.getByText("Leave Weekend crew?")).toBeOnTheScreen();

      await act(async () => finishLeave());

      await waitFor(() => expect(router.dismissAll).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.queryByText("Leave Weekend crew?")).not.toBeOnTheScreen(),
      );
    });

    it("keeps the confirmation open when leaving fails", async () => {
      jest
        .mocked(leaveChat)
        .mockRejectedValue(axiosError(500, { message: "Try again later" }));
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Leave group/ }),
      );
      await fireEvent.press(screen.getByRole("button", { name: /Leave$/ }));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Try again later"),
      );
      expect(screen.getByText("Leave Weekend crew?")).toBeOnTheScreen();
      expect(router.dismissAll).not.toHaveBeenCalled();
    });
  });
});
