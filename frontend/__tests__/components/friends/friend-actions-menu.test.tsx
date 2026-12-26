import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";
import { toast } from "sonner-native";
import { notifyManager } from "@tanstack/react-query";

import {
  FriendActionsMenu,
  type FriendActionsPerson,
} from "@/components/friends/friend-actions-menu";
import { blockUser } from "@/lib/api/blocks";
import {
  addFavorite,
  muteFriend,
  removeFavorite,
  removeFriend,
  unmuteFriend,
} from "@/lib/api/friends";
import { axiosError, axiosResponse, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import { deferred, getModal, settleQueryClient } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/blocks");

const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});

function friend(
  overrides: Partial<FriendActionsPerson> = {},
): FriendActionsPerson {
  return {
    user: anna,
    isFriend: true,
    favorite: false,
    muted: false,
    ...overrides,
  };
}

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

let queryClient = createTestQueryClient();

// Mutations started from the menu settle after it closes: let them finish inside act.
afterEach(() => settleQueryClient(queryClient));

async function renderMenu(person = friend(), onBlocked?: () => void) {
  const onClose = jest.fn();
  queryClient = createTestQueryClient();
  const view = await renderWithProviders(
    <FriendActionsMenu
      person={person}
      visible
      onClose={onClose}
      onBlocked={onBlocked}
    />,
    { queryClient },
  );
  return { ...view, onClose };
}

describe("FriendActionsMenu", () => {
  describe("menu", () => {
    it("shows the person and every action for a friend", async () => {
      await renderMenu();

      expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
      expect(screen.getByText("@anna")).toBeOnTheScreen();
      expect(screen.getAllByRole("menuitem")).toHaveLength(6);
      for (const label of [
        "Add to favorites",
        "Add to group",
        "Mute routes",
        "Share profile",
        "Remove friend",
        "Block",
      ]) {
        expect(screen.getByRole("menuitem", { name: label })).toBeOnTheScreen();
      }
    });

    it("offers only Share profile and Block for someone who is not a friend", async () => {
      await renderMenu(friend({ isFriend: false }));

      expect(screen.getAllByRole("menuitem")).toHaveLength(2);
      expect(
        screen.getByRole("menuitem", { name: "Share profile" }),
      ).toBeOnTheScreen();
      expect(screen.getByRole("menuitem", { name: "Block" })).toBeOnTheScreen();
    });

    it("renders nothing while hidden", async () => {
      await renderWithProviders(
        <FriendActionsMenu
          person={friend()}
          visible={false}
          onClose={jest.fn()}
        />,
      );

      expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    });

    it("closes from the close button and the system back gesture", async () => {
      const { onClose } = await renderMenu();

      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await fireEvent(getModal(), "requestClose");

      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("adds a friend to favorites and closes", async () => {
      jest.mocked(addFavorite).mockResolvedValue(axiosResponse(undefined));
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Add to favorites" }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(addFavorite).toHaveBeenCalledWith(2));
    });

    it("removes a favorite friend from favorites", async () => {
      jest.mocked(removeFavorite).mockResolvedValue(axiosResponse(undefined));
      const { onClose } = await renderMenu(friend({ favorite: true }));

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Remove from favorites" }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(removeFavorite).toHaveBeenCalledWith(2));
    });

    it("mutes a friend's routes with a toast", async () => {
      jest.mocked(muteFriend).mockResolvedValue(axiosResponse(undefined));
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Mute routes" }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Anna's routes muted"),
      );
      expect(muteFriend).toHaveBeenCalledWith(2);
    });

    it("unmutes a muted friend's routes", async () => {
      jest.mocked(unmuteFriend).mockResolvedValue(axiosResponse(undefined));
      await renderMenu(friend({ muted: true }));

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Unmute routes" }),
      );

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Anna's routes unmuted"),
      );
      expect(unmuteFriend).toHaveBeenCalledWith(2);
    });

    it("closes and opens the add-to-group picker", async () => {
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Add to group" }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/add-to-group/[userId]",
        params: { userId: "2" },
      });
    });

    it("shares the profile link and closes", async () => {
      const share = jest
        .spyOn(Share, "share")
        .mockResolvedValue({ action: "sharedAction", activityType: undefined });
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Share profile" }),
      );

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
      expect(share).toHaveBeenCalledWith(
        {
          title: "Shmap profile",
          message: "Add Anna Nowak on Shmap! https://shmap.dev/u/anna",
        },
        { dialogTitle: "Share profile", subject: "Anna Nowak on Shmap" },
      );
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("shows a toast when the share dialog cannot open, then closes", async () => {
      jest.spyOn(Share, "share").mockRejectedValue(new Error("No activity"));
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Share profile" }),
      );

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't open the share dialog",
      );
    });
  });

  describe("remove friend", () => {
    it("asks for confirmation before removing", async () => {
      const { onClose } = await renderMenu();

      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Remove friend" }),
      );

      expect(screen.getByText("Remove Anna?")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Anna will be removed from your friends and won't be notified. You can send a new request later.",
        ),
      ).toBeOnTheScreen();
      expect(removeFriend).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("removes the friend and closes after the server confirms", async () => {
      const pending = deferred<AxiosResponse<void>>();
      jest.mocked(removeFriend).mockReturnValue(pending.promise);
      const { onClose } = await renderMenu();
      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Remove friend" }),
      );

      await fireEvent.press(screen.getByRole("button", { name: /Remove$/ }));

      expect(jest.mocked(removeFriend).mock.calls[0][0]).toBe(2);
      expect(
        await screen.findByRole("button", { name: /Removing…$/ }),
      ).toBeDisabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

      // The system back gesture cannot close the popup while the request runs.
      await fireEvent(getModal(), "requestClose");
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => pending.resolve(axiosResponse(undefined)));
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("keeps the popup open and shows a toast when removing fails", async () => {
      jest
        .mocked(removeFriend)
        .mockRejectedValue(axiosError(500, { message: "Server error" }));
      const { onClose } = await renderMenu();
      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Remove friend" }),
      );

      await fireEvent.press(screen.getByRole("button", { name: /Remove$/ }));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Server error"),
      );
      expect(
        await screen.findByRole("button", { name: /Remove$/ }),
      ).toBeEnabled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("closes from Cancel and the system back gesture", async () => {
      const { onClose } = await renderMenu();
      await fireEvent.press(
        screen.getByRole("menuitem", { name: "Remove friend" }),
      );

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      await fireEvent(getModal(), "requestClose");

      expect(onClose).toHaveBeenCalledTimes(2);
      expect(removeFriend).not.toHaveBeenCalled();
    });
  });

  describe("block", () => {
    it("warns that blocking a friend also removes the friendship", async () => {
      await renderMenu();

      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));

      expect(screen.getByText("Block Anna?")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Anna won't be able to find you, see your profile or send you requests, and won't be notified. This also removes Anna from your friends. You can unblock Anna in Settings.",
        ),
      ).toBeOnTheScreen();
    });

    it("leaves out the friendship note for someone who is not a friend", async () => {
      await renderMenu(friend({ isFriend: false }));

      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));

      expect(
        screen.getByText(
          "Anna won't be able to find you, see your profile or send you requests, and won't be notified. You can unblock Anna in Settings.",
        ),
      ).toBeOnTheScreen();
    });

    it("blocks, closes and reports the block after the server confirms", async () => {
      const pending = deferred<AxiosResponse<void>>();
      jest.mocked(blockUser).mockReturnValue(pending.promise);
      const onBlocked = jest.fn();
      const { onClose } = await renderMenu(friend(), onBlocked);
      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));

      await fireEvent.press(screen.getByRole("button", { name: /Block$/ }));

      expect(blockUser).toHaveBeenCalledWith(2);
      expect(
        await screen.findByRole("button", { name: /Blocking…$/ }),
      ).toBeDisabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

      await fireEvent(getModal(), "requestClose");
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => pending.resolve(axiosResponse(undefined)));
      await waitFor(() => expect(onBlocked).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith("Anna blocked");
    });

    it("closes after blocking without an onBlocked callback", async () => {
      jest.mocked(blockUser).mockResolvedValue(axiosResponse(undefined));
      const { onClose } = await renderMenu(friend({ isFriend: false }));
      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));

      await fireEvent.press(screen.getByRole("button", { name: /Block$/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("closes from Cancel without blocking", async () => {
      const { onClose } = await renderMenu();
      await fireEvent.press(screen.getByRole("menuitem", { name: "Block" }));

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(blockUser).not.toHaveBeenCalled();
    });
  });
});
