import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Platform, Pressable, ScrollView, Text } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";

import {
  MessageList,
  type MessageListProps,
} from "@/components/chats/message-list";
import { useSendMessage } from "@/hooks/useSendMessage";
import { getChatMessages, sendChatMessage } from "@/lib/api/chats";
import { getMe } from "@/lib/api/users";
import type { ChatMessageResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makePlace,
  makePlaceMessage,
  makeProfile,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { hostsOfType, isSpinnerShown } from "./chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/users");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "client-1") }));

const CHAT_ID = 50;
const me = makeProfile({ id: 1 });
const anna = makeUser({ id: 2 });
const myUser = makeUser({
  id: 1,
  username: "jan",
  firstName: "Jan",
  lastName: "Kowalski",
});

const hi = makeTextMessage({
  id: 101,
  sender: anna,
  text: "Hi",
  createdAt: "2026-01-14T18:00:00",
});
const onMyWay = makeTextMessage({
  id: 102,
  sender: myUser,
  text: "On my way",
  createdAt: "2026-01-15T10:30:00",
});
const seeYou = makeTextMessage({
  id: 103,
  sender: anna,
  text: "See you",
  createdAt: "2026-01-15T11:00:00",
});
const messages = [seeYou, onMyWay, hi];

/** Renders the list next to a composer-like button that sends through the real hook. */
function SendHarness({
  content,
}: {
  content: Parameters<ReturnType<typeof useSendMessage>["send"]>[0];
}) {
  const { send } = useSendMessage(CHAT_ID);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Test send"
      onPress={() => send(content)}
    >
      <Text>Test send</Text>
    </Pressable>
  );
}

function renderList(
  props: Partial<MessageListProps> = {},
  harness?: React.ReactElement,
) {
  return renderWithProviders(
    <>
      <MessageList chatId={CHAT_ID} isGroup={false} {...props} />
      {harness}
    </>,
  );
}

function scrollHost() {
  return hostsOfType("RCTScrollView")[0];
}

function scrollEvent(y: number) {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentInset: { top: 0, bottom: 0, left: 0, right: 0 },
      contentSize: { width: 320, height: 3000 },
      layoutMeasurement: { width: 320, height: 600 },
      zoomScale: 1,
    },
    timeStamp: Date.now(),
  };
}

/** Scrolls away from the newest message like a user drag would. */
async function scrollUp() {
  await fireEvent(scrollHost(), "scrollBeginDrag", scrollEvent(0));
  await fireEvent.scroll(scrollHost(), scrollEvent(400));
}

function addIncoming(queryClient: QueryClient, message: ChatMessageResponse) {
  queryClient.setQueryData<{
    pages: ChatMessageResponse[][];
    pageParams: (number | null)[];
  }>(
    ["chats", CHAT_ID, "messages"],
    (data) =>
      data && {
        ...data,
        pages: [[message, ...data.pages[0]], ...data.pages.slice(1)],
      },
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-01-15T12:00:00"));
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  jest.mocked(getChatMessages).mockResolvedValue(axiosResponse(messages));
});

afterEach(() => {
  jest.useRealTimers();
});

describe("MessageList", () => {
  it("shows a spinner while messages load", async () => {
    jest.mocked(getChatMessages).mockReturnValue(new Promise(() => {}));
    await renderList();

    expect(isSpinnerShown()).toBe(true);
    expect(screen.queryByText("Hi")).not.toBeOnTheScreen();
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getChatMessages)
      .mockRejectedValueOnce(axiosError(500, { message: "Messages are down" }));
    await renderList();

    expect(await screen.findByText("Messages are down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    expect(getChatMessages).toHaveBeenCalledTimes(2);
    expect(getChatMessages).toHaveBeenLastCalledWith(CHAT_ID, null);
  });

  it("shows messages with day chips and no unread divider before the read position is known", async () => {
    await renderList();

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    expect(screen.getByText("On my way")).toBeOnTheScreen();
    expect(screen.getByText("Hi")).toBeOnTheScreen();
    expect(screen.getByText("Today")).toBeOnTheScreen();
    expect(screen.getByText("Yesterday")).toBeOnTheScreen();
    expect(screen.getByText("11:00")).toBeOnTheScreen();
    expect(screen.queryByText("Unread messages")).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Scroll to the newest message" }),
    ).not.toBeOnTheScreen();
  });

  it("marks where unread messages start and scrolls to them, retrying a few times", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    await renderList({ readUpTo: 101 });

    expect(await screen.findByText("Unread messages")).toBeOnTheScreen();

    // The divider is off screen (nothing is measured in tests), so scrollToIndex fails:
    // the list jumps to an estimated offset and retries after 50 ms, at most 3 times.
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(scrollTo).toHaveBeenCalledTimes(3);
    expect(scrollTo).toHaveBeenCalledWith({ animated: false, y: 0 });
  });

  it("shows no divider when everything was read", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    await renderList({ readUpTo: 103 });

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Unread messages")).not.toBeOnTheScreen();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("decides the read position on an empty chat without a divider", async () => {
    jest.mocked(getChatMessages).mockResolvedValue(axiosResponse([]));
    const { queryClient } = await renderList({ readUpTo: null });

    await waitFor(() => {
      expect(
        queryClient.getQueryState(["chats", CHAT_ID, "messages"])?.status,
      ).toBe("success");
      expect(queryClient.getQueryState(["users", "me"])?.status).toBe(
        "success",
      );
    });
    // Let the list render with both answers before the next message arrives.
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    // A message that arrives later is newer than the position at open, so it is not "unread".
    await act(async () => {
      addIncoming(queryClient, seeYou);
    });

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    expect(screen.queryByText("Unread messages")).not.toBeOnTheScreen();
  });

  it("waits for the profile before marking unread messages", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    await renderList({ readUpTo: 101 });

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    expect(screen.queryByText("Unread messages")).not.toBeOnTheScreen();
  });

  it("dismisses the keyboard on a tap but not on a drag", async () => {
    await renderList();
    await screen.findByText("See you");
    const list = scrollHost();

    await fireEvent(list, "touchEnd", {
      nativeEvent: { pageX: 10, pageY: 10 },
    });
    expect(KeyboardController.dismiss).not.toHaveBeenCalled();

    await fireEvent(list, "touchStart", {
      nativeEvent: { pageX: 100, pageY: 300 },
    });
    await fireEvent(list, "touchEnd", {
      nativeEvent: { pageX: 100, pageY: 360 },
    });
    expect(KeyboardController.dismiss).not.toHaveBeenCalled();

    await fireEvent(list, "touchStart", {
      nativeEvent: { pageX: 100, pageY: 300 },
    });
    await fireEvent(list, "touchEnd", {
      nativeEvent: { pageX: 104, pageY: 306 },
    });
    expect(KeyboardController.dismiss).toHaveBeenCalledTimes(1);
  });

  it("uses interactive keyboard dismissal on iOS and on-drag elsewhere", async () => {
    await renderList();
    await screen.findByText("See you");
    expect(scrollHost()).toHaveProp("keyboardDismissMode", "on-drag");
    await screen.unmount();

    jest.replaceProperty(Platform, "OS", "ios");
    await renderList();
    await screen.findByText("See you");
    expect(scrollHost()).toHaveProp("keyboardDismissMode", "interactive");
  });

  it("counts new incoming messages below and scrolls back down", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    const { queryClient } = await renderList();
    await screen.findByText("See you");

    await scrollUp();
    const button = await screen.findByRole("button", {
      name: "Scroll to the newest message",
    });
    expect(screen.queryByText("1")).not.toBeOnTheScreen();

    await act(async () => {
      addIncoming(
        queryClient,
        makeTextMessage({
          id: 104,
          sender: anna,
          text: "Where are you?",
          createdAt: "2026-01-15T11:30:00",
        }),
      );
      addIncoming(
        queryClient,
        makeTextMessage({
          id: 105,
          sender: myUser,
          text: "Close",
          createdAt: "2026-01-15T11:31:00",
        }),
      );
    });
    expect(await screen.findByText("Where are you?")).toBeOnTheScreen();
    // Only the other person's message counts.
    expect(screen.getByText("1")).toBeOnTheScreen();

    await fireEvent.press(button);

    expect(scrollTo).toHaveBeenLastCalledWith({ animated: true, y: 0 });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Scroll to the newest message" }),
      ).not.toBeOnTheScreen(),
    );
  });

  it("counts every new message as incoming while the profile is unknown", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderList();
    await screen.findByText("See you");

    await scrollUp();
    await act(async () => {
      addIncoming(
        queryClient,
        makeTextMessage({
          id: 105,
          sender: myUser,
          text: "Close",
          createdAt: "2026-01-15T11:31:00",
        }),
      );
    });

    expect(await screen.findByText("1")).toBeOnTheScreen();
  });

  it("starts counting from zero when scrolled up in an empty chat", async () => {
    jest.mocked(getChatMessages).mockResolvedValue(axiosResponse([]));
    const { queryClient } = await renderList();
    await waitFor(() => expect(hostsOfType("RCTScrollView")).toHaveLength(1));

    await scrollUp();
    await act(async () => {
      addIncoming(queryClient, seeYou);
    });

    expect(await screen.findByText("See you")).toBeOnTheScreen();
    expect(screen.getByText("1")).toBeOnTheScreen();
  });

  it("loads older messages at the end of the list, once at a time", async () => {
    const firstPage = Array.from({ length: 30 }, (_, index) =>
      makeTextMessage({
        id: 200 - index,
        sender: anna,
        text: `Message ${200 - index}`,
        createdAt: "2026-01-15T11:00:00",
      }),
    );
    jest
      .mocked(getChatMessages)
      .mockResolvedValueOnce(axiosResponse(firstPage));
    let resolveOlder: () => void = () => {};
    jest.mocked(getChatMessages).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOlder = () => resolve(axiosResponse([hi]));
      }) as ReturnType<typeof getChatMessages>,
    );
    await renderList();
    await screen.findByText("Message 200");

    await fireEvent(scrollHost(), "endReached", { distanceFromEnd: 0 });
    expect(getChatMessages).toHaveBeenLastCalledWith(CHAT_ID, 171);
    await waitFor(() => expect(isSpinnerShown()).toBe(true));

    await fireEvent(scrollHost(), "endReached", { distanceFromEnd: 0 });
    expect(getChatMessages).toHaveBeenCalledTimes(2);

    await act(async () => resolveOlder());
    expect(await screen.findByText("Hi")).toBeOnTheScreen();
    await waitFor(() => expect(isSpinnerShown()).toBe(false));

    // The last page was short, so there is nothing older to load.
    await fireEvent(scrollHost(), "endReached", { distanceFromEnd: 0 });
    expect(getChatMessages).toHaveBeenCalledTimes(2);
  });

  it("opens the sender's profile from a group message", async () => {
    await renderList({ isGroup: true });

    const [newestRunAvatar] = await screen.findAllByRole("button", {
      name: "Open Anna Nowak's profile",
    });
    await fireEvent.press(newestRunAvatar);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/user/[username]",
      params: { username: "anna" },
    });
  });

  it("passes place long presses up", async () => {
    const place = makePlace();
    jest.mocked(getChatMessages).mockResolvedValue(
      axiosResponse([
        makePlaceMessage({
          sender: anna,
          place,
          createdAt: "2026-01-15T11:00:00",
        }),
      ]),
    );
    const onPlaceLongPress = jest.fn();
    await renderList({ onPlaceLongPress });

    await fireEvent(
      await screen.findByHintText("Opens the place on the map"),
      "longPress",
    );

    expect(onPlaceLongPress).toHaveBeenCalledWith(place);
    await screen.findByText(/OpenStreetMap/);
  });

  it("shows a pending text message until the server confirms it", async () => {
    let resolveSend: () => void = () => {};
    jest.mocked(sendChatMessage).mockReturnValue(
      new Promise((resolve) => {
        resolveSend = () =>
          resolve(
            axiosResponse(
              makeTextMessage({
                id: 104,
                sender: myUser,
                text: "Almost there",
                clientId: "client-1",
                createdAt: "2026-01-15T11:59:00",
              }),
            ),
          );
      }) as ReturnType<typeof sendChatMessage>,
    );
    await renderList({}, <SendHarness content={{ text: "Almost there" }} />);
    await screen.findByText("See you");

    await fireEvent.press(screen.getByRole("button", { name: "Test send" }));

    expect(await screen.findByText("Almost there")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sending")).toBeOnTheScreen();
    expect(
      screen.queryByHintText("Sends the message again"),
    ).not.toBeOnTheScreen();
    expect(sendChatMessage).toHaveBeenCalledWith(CHAT_ID, {
      text: "Almost there",
      clientId: "client-1",
    });

    await act(async () => resolveSend());

    await waitFor(() =>
      expect(screen.queryByLabelText("Sending")).not.toBeOnTheScreen(),
    );
    expect(screen.getAllByText("Almost there")).toHaveLength(1);
    expect(screen.getByText("11:59")).toBeOnTheScreen();
  });

  it("shows a failed message and sends it again on tap", async () => {
    jest.mocked(sendChatMessage).mockRejectedValueOnce(networkFailure());
    jest.mocked(sendChatMessage).mockReturnValueOnce(new Promise(() => {}));
    await renderList({}, <SendHarness content={{ text: "Almost there" }} />);
    await screen.findByText("See you");

    await fireEvent.press(screen.getByRole("button", { name: "Test send" }));

    const failed = await screen.findByHintText("Sends the message again");
    expect(screen.getByText("Not sent · Tap to retry")).toBeOnTheScreen();

    await fireEvent.press(failed);

    expect(await screen.findByLabelText("Sending")).toBeOnTheScreen();
    expect(screen.queryByText("Not sent · Tap to retry")).not.toBeOnTheScreen();
    expect(sendChatMessage).toHaveBeenCalledTimes(2);
    expect(sendChatMessage).toHaveBeenLastCalledWith(CHAT_ID, {
      text: "Almost there",
      clientId: "client-1",
    });
  });

  it("shows a pending place card while a place is being sent", async () => {
    jest.mocked(sendChatMessage).mockReturnValue(new Promise(() => {}));
    await renderList(
      {},
      <SendHarness content={{ place: makePlace({ name: "Old Town" }) }} />,
    );
    await screen.findByText("See you");

    await fireEvent.press(screen.getByRole("button", { name: "Test send" }));

    expect(await screen.findByText("Old Town")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sending")).toBeOnTheScreen();
    await screen.findAllByText(/OpenStreetMap/);
  });
});

function networkFailure() {
  return axiosError(500, { message: "Server error" });
}
