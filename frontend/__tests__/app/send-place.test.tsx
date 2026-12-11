import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "sonner-native";

import SendPlaceScreen from "@/app/send-place";
import { getChats, openDirectChat, sendChatMessage } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeFriend,
  makeGroupChatSummary,
  makePlace,
  makePlaceMessage,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  disposeQueryClient,
  settleAsyncWork,
} from "../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");

const place = makePlace();
const anna = makeUser({ id: 2 });
const weekend = makeGroupChatSummary({
  id: 51,
  name: "Weekend crew",
  memberIds: [3, 4],
});
let queryClient: QueryClient;

function renderScreen() {
  queryClient = createChatsQueryClient();
  return renderWithProviders(<SendPlaceScreen />, { queryClient });
}

beforeEach(() => {
  let uuid = 0;
  jest.mocked(Crypto.randomUUID).mockImplementation(() => `client-${++uuid}`);
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ place: JSON.stringify(place) });
  jest.mocked(getChats).mockResolvedValue(axiosResponse([weekend]));
  jest
    .mocked(getFriends)
    .mockResolvedValue(axiosResponse([makeFriend({ user: anna })]));
  jest
    .mocked(openDirectChat)
    .mockResolvedValue(axiosResponse(makeChat({ id: 50, members: [anna] })));
  jest
    .mocked(sendChatMessage)
    .mockImplementation(async (chatId) =>
      axiosResponse(makePlaceMessage({ id: 500 + chatId, place })),
    );
});

describe("SendPlaceScreen", () => {
  afterEach(async () => {
    await settleAsyncWork();
    // The place preview's static map starts a 30-minute gc timer on unmount: unmount first.
    await screen.unmount();
    disposeQueryClient(queryClient);
  });

  it("explains when the place in the link cannot be read", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ place: "{oops" });
    await renderScreen();

    expect(
      screen.getByRole("heading", { name: "Send place" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("This place couldn't be opened")).toBeOnTheScreen();
    expect(
      screen.getByText("Go back and pick the place again."),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Send" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the place and needs a target before sending", async () => {
    await renderScreen();

    expect(screen.getByText("Palace of Culture")).toBeOnTheScreen();
    expect(
      await screen.findByRole("checkbox", { name: /Weekend crew/ }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Weekend crew/ }),
    );
    expect(screen.getByRole("button", { name: "Send · 1" })).toBeEnabled();
    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Weekend crew/ }),
    );
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("opens adding friends from the empty state", async () => {
    jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
    jest.mocked(getFriends).mockResolvedValue(axiosResponse([]));
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: /Add friends/ }),
    );

    expect(router.push).toHaveBeenCalledWith("/friends/add");
  });

  it("sends to a group and names it in the confirmation", async () => {
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Weekend crew/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send · 1" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sent to Weekend crew"),
    );
    expect(sendChatMessage).toHaveBeenCalledWith(51, {
      place,
      clientId: "client-1",
    });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("opens the direct chat to send to a friend and names them", async () => {
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Anna Nowak/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send · 1" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sent to Anna"),
    );
    expect(openDirectChat).toHaveBeenCalledWith(2);
    expect(sendChatMessage).toHaveBeenCalledWith(50, {
      place,
      clientId: "client-1",
    });
  });

  it("counts the chats when sending to several", async () => {
    let finish: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    jest.mocked(sendChatMessage).mockImplementation(async (chatId) => {
      await gate;
      return axiosResponse(makePlaceMessage({ id: 500 + chatId, place }));
    });
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Weekend crew/ }),
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Send · 2" }));

    expect(
      await screen.findByRole("button", { name: "Sending…" }),
    ).toBeDisabled();
    await act(async () => finish());

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sent to 2 chats"),
    );
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed target selected and retries it with the same client id", async () => {
    jest.mocked(sendChatMessage).mockImplementation(async (chatId) => {
      if (chatId === 51) throw axiosError(500, { message: "Try again" });
      return axiosResponse(makePlaceMessage({ id: 550, place }));
    });
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Weekend crew/ }),
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Send · 2" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't send to 1 of 2 chats"),
    );
    expect(
      await screen.findByRole("button", { name: "Send · 1" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("checkbox", { name: /Weekend crew/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Anna Nowak/ }),
    ).not.toBeChecked();
    expect(router.back).not.toHaveBeenCalled();

    jest.mocked(sendChatMessage).mockClear();
    jest
      .mocked(sendChatMessage)
      .mockResolvedValue(axiosResponse(makePlaceMessage({ id: 551, place })));
    await fireEvent.press(screen.getByRole("button", { name: "Send · 1" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sent to Weekend crew"),
    );
    // The retry reuses the id from the first try, so the server can drop a duplicate.
    expect(sendChatMessage).toHaveBeenCalledWith(51, {
      place,
      clientId: "client-1",
    });
    expect(Crypto.randomUUID).toHaveBeenCalledTimes(2);
  });

  it("reports a single failed send", async () => {
    jest
      .mocked(openDirectChat)
      .mockRejectedValue(axiosError(403, { code: "NOT_FRIENDS" }));
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Anna Nowak/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send · 1" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't send the place"),
    );
    expect(sendChatMessage).not.toHaveBeenCalled();
  });
});
