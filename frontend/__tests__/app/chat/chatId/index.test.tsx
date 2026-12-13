import { PortalHost } from "@rn-primitives/portal";
import type { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import { router, useLocalSearchParams } from "expo-router";

import ChatScreen from "@/app/chat/[chatId]/index";
import { blockUser } from "@/lib/api/blocks";
import {
  getChat,
  getChatMessages,
  markChatRead,
  sendChatMessage,
} from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import { getPublicProfile } from "@/lib/api/profiles";
import { createRoute, getChatRoutes } from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import { getOpenChatId } from "@/lib/open-chat";
import type { ChatResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeFriend,
  makePlaceMessage,
  makeProfile,
  makePublicProfile,
  makeRoute,
  makeRouteSummary,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  disposeQueryClient,
  isSpinnerShown,
  mockViewMeasure,
  settleAsyncWork,
} from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "client-1") }));
jest.mock("@/lib/api/blocks");
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/profiles");
jest.mock("@/lib/api/routes");
jest.mock("@/lib/api/users");

const anna = makeUser({ id: 2 });
const direct = makeChat({ id: 50, members: [anna], lastReadMessageId: 100 });
const group = makeChat({
  id: 50,
  type: "GROUP",
  name: "Weekend crew",
  members: [anna, makeUser({ id: 3, username: "ola", firstName: "Ola" })],
  lastReadMessageId: 100,
});

function useChatResponse(chat: ChatResponse) {
  jest.mocked(getChat).mockResolvedValue(axiosResponse(chat));
}

let queryClient: QueryClient;

function renderScreen() {
  queryClient = createChatsQueryClient();
  return renderWithProviders(
    <>
      <ChatScreen />
      <PortalHost />
    </>,
    { queryClient },
  );
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "50" });
  useChatResponse(direct);
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest
    .mocked(getChatMessages)
    .mockResolvedValue(
      axiosResponse([
        makeTextMessage({ id: 100, sender: anna, text: "Hi Jan" }),
      ]),
    );
  jest
    .mocked(getFriends)
    .mockResolvedValue(axiosResponse([makeFriend({ user: anna })]));
  jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([]));
  jest.mocked(markChatRead).mockResolvedValue(axiosResponse(undefined));
  jest
    .mocked(getPublicProfile)
    .mockResolvedValue(
      axiosResponse(makePublicProfile({ relationship: "NONE" })),
    );
});

describe("ChatScreen", () => {
  // Registered inside the describe so it runs before the library cleanup unmounts the screen.
  afterEach(async () => {
    await settleAsyncWork();
    // Long gc timers (static maps, sends) start when the screen unmounts: unmount first.
    await screen.unmount();
    disposeQueryClient(queryClient);
  });

  it("shows a spinner while the chat loads", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(isSpinnerShown()).toBe(true);
    expect(
      screen.queryByRole("button", { name: "Chat options" }),
    ).not.toBeOnTheScreen();
  });

  it("marks the chat as open while focused and clears its notifications", async () => {
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValue([
        {
          request: {
            identifier: "n-1",
            content: { data: { type: "chat.message", chatId: 50 } },
          },
        },
      ] as unknown as Notifications.Notification[]);
    await renderScreen();

    expect(getOpenChatId()).toBe(50);
    await waitFor(() =>
      expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(
        "n-1",
      ),
    );
    await screen.findByText("Hi Jan");

    await screen.unmount();
    expect(getOpenChatId()).toBeNull();
  });

  it("logs a warning when clearing notifications fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("notifications unavailable");
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockRejectedValue(failure);
    await renderScreen();

    await waitFor(() => expect(warn).toHaveBeenCalledWith(failure));
    await screen.findByText("Hi Jan");
  });

  it("explains a chat that is no longer available", async () => {
    jest
      .mocked(getChat)
      .mockRejectedValue(
        axiosError(404, { code: "CHAT_NOT_FOUND", message: "Chat not found" }),
      );
    await renderScreen();

    expect(
      await screen.findByText("This chat isn't available"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("You may have left it, or it no longer exists"),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeOnTheScreen();
  });

  it("shows other load errors and retries", async () => {
    jest
      .mocked(getChat)
      .mockRejectedValue(axiosError(500, { message: "Chats are down" }));
    await renderScreen();

    expect(await screen.findByText("Chats are down")).toBeOnTheScreen();

    useChatResponse(direct);
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Hi Jan")).toBeOnTheScreen();
  });

  describe("direct chat", () => {
    it("shows the messages, sends a text and marks new messages read", async () => {
      jest
        .mocked(getChatMessages)
        .mockResolvedValue(
          axiosResponse([
            makeTextMessage({ id: 101, sender: anna, text: "Are you coming?" }),
          ]),
        );
      jest
        .mocked(sendChatMessage)
        .mockResolvedValue(
          axiosResponse(
            makeTextMessage({ id: 102, sender: makeUser({ id: 1 }) }),
          ),
        );
      await renderScreen();

      expect(await screen.findByText("Are you coming?")).toBeOnTheScreen();
      await waitFor(() => expect(markChatRead).toHaveBeenCalledWith(50, 101));

      await fireEvent.changeText(screen.getByLabelText("Message"), "On my way");
      await fireEvent.press(screen.getByRole("button", { name: "Send" }));

      await waitFor(() =>
        expect(sendChatMessage).toHaveBeenCalledWith(50, {
          text: "On my way",
          clientId: "client-1",
        }),
      );
    });

    it("opens the other person's profile from the header", async () => {
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Anna Nowak/ }),
      );

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/user/[username]",
        params: { username: "anna" },
      });
    });

    it("opens the friend menu with the friend's settings and leaves after blocking", async () => {
      jest
        .mocked(getFriends)
        .mockResolvedValue(
          axiosResponse([
            makeFriend({ user: anna, favorite: true, muted: true }),
          ]),
        );
      jest.mocked(blockUser).mockResolvedValue(axiosResponse(undefined));
      await renderScreen();
      await screen.findByText("Hi Jan");
      await waitFor(() => expect(getFriends).toHaveBeenCalled());
      await settleAsyncWork();

      await fireEvent.press(
        screen.getByRole("button", { name: "Chat options" }),
      );

      expect(
        screen.getByRole("menuitem", { name: "Remove from favorites" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("menuitem", { name: "Unmute routes" }),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));
      await fireEvent.press(
        screen.getByRole("button", { name: /^Block$|Block$/ }),
      );

      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(blockUser).toHaveBeenCalledWith(2);
    });

    it("treats someone missing from the friends list as not a favorite and not muted", async () => {
      jest.mocked(getFriends).mockResolvedValue(axiosResponse([]));
      await renderScreen();
      await screen.findByText("Hi Jan");
      await waitFor(() => expect(getFriends).toHaveBeenCalled());
      await settleAsyncWork();

      await fireEvent.press(
        screen.getByRole("button", { name: "Chat options" }),
      );

      expect(
        screen.getByRole("menuitem", { name: "Add to favorites" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("menuitem", { name: "Mute routes" }),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await waitFor(() =>
        expect(
          screen.queryByRole("menuitem", { name: "Mute routes" }),
        ).not.toBeOnTheScreen(),
      );
    });

    it("does nothing from the header of a direct chat without the other person", async () => {
      useChatResponse({ ...direct, members: [] });
      await renderScreen();
      await screen.findByText("Hi Jan");

      await fireEvent.press(
        screen.getByRole("button", { name: "Chat options" }),
      );
      // The header title has no text without the other person, so its accessible name is empty.
      await fireEvent.press(screen.getByRole("button", { name: "" }));

      expect(router.push).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("menuitem", { name: "Block" }),
      ).not.toBeOnTheScreen();
    });

    it("shows a read-only bar instead of the composer for an ex-friend", async () => {
      useChatResponse({ ...direct, canSend: false });
      await renderScreen();

      expect(await screen.findByText("Hi Jan")).toBeOnTheScreen();
      expect(
        await screen.findByRole("button", { name: "Add friend" }),
      ).toBeOnTheScreen();
      expect(screen.queryByLabelText("Message")).not.toBeOnTheScreen();
      expect(getPublicProfile).toHaveBeenCalledWith("anna");
    });

    it("shows a read-only bar without a name when the other person is gone", async () => {
      useChatResponse({ ...direct, canSend: false, members: [] });
      await renderScreen();

      expect(await screen.findByText("Hi Jan")).toBeOnTheScreen();
      expect(screen.queryByLabelText("Message")).not.toBeOnTheScreen();
      expect(getPublicProfile).not.toHaveBeenCalled();
    });
  });

  describe("group chat", () => {
    beforeEach(() => useChatResponse(group));

    it("opens the group info from the title and the options button", async () => {
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: /Weekend crew/ }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Chat options" }),
      );

      const info = {
        pathname: "/chat/[chatId]/info",
        params: { chatId: "50" },
      };
      expect(router.push).toHaveBeenNthCalledWith(1, info);
      expect(router.push).toHaveBeenNthCalledWith(2, info);
    });

    it("shows the latest planned route and opens it or the route list", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(
        axiosResponse([
          makeRouteSummary({ id: 300, name: "Old Town walk" }),
          makeRouteSummary({ id: 301, name: "Park loop" }),
          makeRouteSummary({
            id: 302,
            name: "Done walk",
            finishedOn: "2026-01-10",
          }),
        ]),
      );
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: "Open route Old Town walk" }),
      );
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: "/route/[routeId]",
        params: { routeId: "300" },
      });
      expect(screen.getByText("2 stops · 2.4 km · +1 more")).toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "All routes in this chat" }),
      );
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: "/chat/[chatId]/routes",
        params: { chatId: "50" },
      });
    });

    it("picks a place to send from the attach menu", async () => {
      mockViewMeasure();
      await renderScreen();
      await screen.findByText("Hi Jan");

      await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
      await fireEvent.press(
        await screen.findByRole("menuitem", { name: /Send place/ }),
      );

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]/pick-place",
        params: { chatId: "50" },
      });
    });

    it("starts a shared route from the attach menu and opens it", async () => {
      mockViewMeasure();
      jest
        .mocked(createRoute)
        .mockResolvedValue(axiosResponse(makeRoute({ id: 900, chatId: 50 })));
      await renderScreen();
      await screen.findByText("Hi Jan");

      await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
      await fireEvent.press(
        await screen.findByRole("menuitem", { name: /Start shared route/ }),
      );
      expect(
        screen.getByText(
          "Everyone in Weekend crew can add places and change the route.",
        ),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("New shared route")).not.toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
      await fireEvent.press(
        await screen.findByRole("menuitem", { name: /Start shared route/ }),
      );
      await fireEvent.changeText(screen.getByLabelText("Name"), "Night walk");
      await fireEvent.press(screen.getByRole("button", { name: "Create" }));

      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith({
          pathname: "/route/[routeId]",
          params: { routeId: "900" },
        }),
      );
      expect(screen.queryByText("New shared route")).not.toBeOnTheScreen();
    });

    it("adds a place from the chat to a route on long press", async () => {
      jest
        .mocked(getChatMessages)
        .mockResolvedValue(
          axiosResponse([makePlaceMessage({ id: 100, sender: anna })]),
        );
      jest
        .mocked(getChatRoutes)
        .mockResolvedValue(axiosResponse([makeRouteSummary()]));
      await renderScreen();

      await fireEvent(
        await screen.findByHintText("Opens the place on the map"),
        "longPress",
      );

      expect(await screen.findByText("Add to route")).toBeOnTheScreen();
      await screen.findByText(/OpenStreetMap/);
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await waitFor(() =>
        expect(screen.queryByText("Add to route")).not.toBeOnTheScreen(),
      );
    });

    it("does not offer adding places to routes in a read-only group", async () => {
      useChatResponse({ ...group, canSend: false });
      jest
        .mocked(getChatMessages)
        .mockResolvedValue(
          axiosResponse([makePlaceMessage({ id: 100, sender: anna })]),
        );
      await renderScreen();

      const card = await screen.findByHintText("Opens the place on the map");
      expect(card.props.accessibilityActions).toBeUndefined();
      // Let the static map preview of the card finish loading.
      await screen.findByText(/OpenStreetMap/);
      expect(screen.queryByLabelText("Message")).not.toBeOnTheScreen();
    });
  });
});
