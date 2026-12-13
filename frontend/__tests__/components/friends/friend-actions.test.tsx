import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";

import { FriendActions } from "@/components/friends/friend-actions";
import { openDirectChat } from "@/lib/api/chats";
import { addFavorite, removeFavorite } from "@/lib/api/friends";
import type { ChatResponse } from "@/lib/types/api";
import { axiosResponse, makeChat } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

describe("FriendActions", () => {
  it("opens the direct chat and disables Message while it opens", async () => {
    const pending = deferred<AxiosResponse<ChatResponse>>();
    jest.mocked(openDirectChat).mockReturnValue(pending.promise);
    await renderWithProviders(<FriendActions friendId={2} favorite={false} />);
    const message = () => screen.getByRole("button", { name: "Message" });

    await fireEvent.press(message());

    expect(openDirectChat).toHaveBeenCalledWith(2);
    await waitFor(() => expect(message()).toBeDisabled());

    await act(async () => pending.resolve(axiosResponse(makeChat({ id: 77 }))));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]",
        params: { chatId: "77" },
      }),
    );
    await waitFor(() => expect(message()).toBeEnabled());
  });

  it("adds a friend to favorites and shows the new state while it saves", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(addFavorite).mockReturnValue(pending.promise);
    await renderWithProviders(<FriendActions friendId={2} favorite={false} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Add to favorites" }),
    );

    expect(addFavorite).toHaveBeenCalledWith(2);
    const shown = await screen.findByRole("button", {
      name: "Remove from favorites",
    });

    await fireEvent.press(shown);
    expect(addFavorite).toHaveBeenCalledTimes(1);
    expect(removeFavorite).not.toHaveBeenCalled();

    await act(async () => pending.resolve(axiosResponse(undefined)));
    // The saved state comes back through the favorite prop after the refetch.
    expect(
      await screen.findByRole("button", { name: "Add to favorites" }),
    ).toBeOnTheScreen();
  });

  it("removes a favorite friend from favorites", async () => {
    jest.mocked(removeFavorite).mockResolvedValue(axiosResponse(undefined));
    await renderWithProviders(<FriendActions friendId={3} favorite />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Remove from favorites" }),
    );

    await waitFor(() => expect(removeFavorite).toHaveBeenCalledWith(3));
    expect(addFavorite).not.toHaveBeenCalled();
  });

  it("opens the add-to-group picker", async () => {
    await renderWithProviders(<FriendActions friendId={4} favorite={false} />);

    await fireEvent.press(screen.getByRole("button", { name: "Add to group" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/add-to-group/[userId]",
      params: { userId: "4" },
    });
  });
});
