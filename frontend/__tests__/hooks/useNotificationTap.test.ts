import { act } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import { router, useSegments } from "expo-router";

import { useNotificationTap } from "@/hooks/useNotificationTap";
import { setOpenChatId } from "@/lib/open-chat";
import { createTestQueryClient, renderHookWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

type Response = NonNullable<
  ReturnType<typeof Notifications.useLastNotificationResponse>
>;

function tap(
  data: unknown,
  actionIdentifier = Notifications.DEFAULT_ACTION_IDENTIFIER,
): Response {
  return {
    actionIdentifier,
    notification: { request: { content: { data } } },
  } as unknown as Response;
}

type Auth = { isAuthenticated?: boolean; isLoading?: boolean };

async function renderTap(
  response: Response | null | undefined,
  auth: Auth = {},
  queryClient = createTestQueryClient(),
) {
  jest
    .mocked(Notifications.useLastNotificationResponse)
    .mockReturnValue(response as Response);
  return renderHookWithProviders(() => useNotificationTap(), {
    auth: { isAuthenticated: true, isLoading: false, ...auth },
    queryClient,
  });
}

beforeEach(() => {
  jest
    .mocked(useSegments)
    .mockReturnValue(["(tabs)", "map"] as string[] as never);
  jest.mocked(router.canDismiss).mockReturnValue(false);
});

afterEach(() => {
  setOpenChatId(null);
});

describe("useNotificationTap", () => {
  it("opens the chat from a tapped message notification", async () => {
    await renderTap(tap({ type: "chat.message", chatId: "50" }));

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(router.dismissAll).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith("/chats");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]",
      params: { chatId: "50" },
    });
    expect(
      jest.mocked(router.navigate).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.push).mock.invocationCallOrder[0]);
  });

  it("closes open modals first", async () => {
    jest.mocked(router.canDismiss).mockReturnValue(true);

    await renderTap(tap({ type: "chat.added", chatId: 51 }));

    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(
      jest.mocked(router.dismissAll).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.navigate).mock.invocationCallOrder[0]);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/chat/[chatId]",
      params: { chatId: "51" },
    });
  });

  it("opens fresh requests from a tapped friend request notification", async () => {
    jest.mocked(router.canDismiss).mockReturnValue(true);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["friend-requests", "incoming"], []);

    await renderTap(
      tap({ type: "friend.request", requestId: 9 }),
      {},
      queryClient,
    );

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(
      queryClient.getQueryState(["friend-requests", "incoming"])?.isInvalidated,
    ).toBe(true);
    expect(router.navigate).toHaveBeenCalledWith(
      { pathname: "/friends/hub", params: { tab: "requests" } },
      { withAnchor: true },
    );
    expect(
      jest.mocked(router.dismissAll).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.navigate).mock.invocationCallOrder[0]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens the new friend's fresh profile from a tapped accepted notification", async () => {
    jest.mocked(router.canDismiss).mockReturnValue(true);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["profiles", "ola"], {});
    queryClient.setQueryData(["friends"], []);

    await renderTap(
      tap({ type: "friend.accepted", userId: 3, username: "ola" }),
      {},
      queryClient,
    );

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(queryClient.getQueryState(["profiles", "ola"])?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(["friends"])?.isInvalidated).toBe(true);
    expect(router.navigate).toHaveBeenCalledWith(
      {
        pathname: "/friends/profile/[username]",
        params: { username: "ola" },
      },
      { withAnchor: true },
    );
    expect(
      jest.mocked(router.dismissAll).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.navigate).mock.invocationCallOrder[0]);
  });

  it("does nothing without a tapped notification", async () => {
    await renderTap(undefined);

    expect(Notifications.clearLastNotificationResponse).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("ignores actions other than opening the notification", async () => {
    await renderTap(tap({ type: "chat.message", chatId: 50 }, "reply"));

    expect(Notifications.clearLastNotificationResponse).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("waits until the session has loaded", async () => {
    const response = tap({ type: "chat.message", chatId: 50 });
    const { rerender } = await renderHookWithProviders(
      () => useNotificationTap(),
      {
        auth: { isAuthenticated: false, isLoading: true },
      },
    );
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(response);
    await rerender({});

    expect(Notifications.clearLastNotificationResponse).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("waits until the app has left the start screen", async () => {
    jest.mocked(useSegments).mockReturnValue([] as string[] as never);
    const { rerender } = await renderTap(
      tap({ type: "chat.message", chatId: 50 }),
    );
    expect(Notifications.clearLastNotificationResponse).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();

    jest.mocked(useSegments).mockReturnValue(["(tabs)"] as string[] as never);
    await act(() => rerender({}));

    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("forgets the tap without opening anything when signed out", async () => {
    jest.mocked(useSegments).mockReturnValue([] as string[] as never);

    await renderTap(tap({ type: "chat.message", chatId: 50 }), {
      isAuthenticated: false,
    });

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    { name: "has no data", data: null },
    {
      name: "has an unknown type",
      data: { type: "route.finished", chatId: 50 },
    },
    {
      name: "has an invalid chat id",
      data: { type: "chat.message", chatId: "abc" },
    },
    {
      name: "has an invalid username",
      data: { type: "friend.accepted", username: "a/b" },
    },
  ])("forgets a notification that $name", async ({ data }) => {
    await renderTap(tap(data));

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("stays put when the chat is already open", async () => {
    setOpenChatId(50);

    await renderTap(tap({ type: "chat.message", chatId: 50 }));

    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});
