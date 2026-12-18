import { useState } from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { DeviceEventEmitter } from "react-native";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "sonner-native";

import FriendsHubScreen from "@/app/(tabs)/friends/hub";
import { createGroupMutationKey } from "@/hooks/useChatMutations";
import { getFriendActivity } from "@/lib/api/friend-activity";
import {
  getIncomingRequestCount,
  getIncomingRequests,
  getSentRequests,
} from "@/lib/api/friend-requests";
import { getFriends } from "@/lib/api/friends";
import type { FriendResponse } from "@/lib/types/api";
import { axiosResponse, makeFriend, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friend-activity");
jest.mock("@/lib/api/chats");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const anna = makeFriend({
  user: makeUser({
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
});
const piotr = makeFriend({
  user: makeUser({
    id: 3,
    username: "piotr",
    firstName: "Piotr",
    lastName: "Zieliński",
  }),
});

function useParamsFromRouter() {
  const [params, setParams] = useState<Record<string, string>>({});
  jest.mocked(router.setParams).mockImplementation((next) =>
    setParams((current) => ({
      ...current,
      ...(next as Record<string, string>),
    })),
  );
  return params;
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockImplementation(useParamsFromRouter);
  jest.mocked(getFriends).mockResolvedValue(axiosResponse([anna, piotr]));
  jest
    .mocked(getIncomingRequestCount)
    .mockResolvedValue(axiosResponse({ count: 0 }));
  jest.mocked(getIncomingRequests).mockResolvedValue(axiosResponse([]));
  jest.mocked(getSentRequests).mockResolvedValue(axiosResponse([]));
  jest.mocked(getFriendActivity).mockResolvedValue(axiosResponse([]));
});

async function renderHub(friends?: FriendResponse[]) {
  if (friends)
    jest.mocked(getFriends).mockResolvedValue(axiosResponse(friends));
  const queryClient = createTestQueryClient();
  const view = await renderWithProviders(<FriendsHubScreen />, { queryClient });
  await screen.findByRole("heading", { name: /All friends/ });
  return view;
}

const header = (name: string) => screen.getByRole("heading", { name });

async function startSelecting() {
  await fireEvent.press(screen.getByRole("button", { name: "Select" }));
}

describe("app/(tabs)/friends/hub", () => {
  it("shows the friends tab and opens Add friends", async () => {
    await renderHub();

    expect(header("Friends")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Friends" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Requests" })).not.toBeSelected();
    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Add friends" }));
    expect(router.push).toHaveBeenCalledWith("/friends/add");
  });

  it("shows the pending request count on the Requests tab", async () => {
    jest
      .mocked(getIncomingRequestCount)
      .mockResolvedValue(axiosResponse({ count: 4 }));
    await renderHub();

    expect(
      await screen.findByRole("tab", { name: "Requests 4" }),
    ).toBeOnTheScreen();
  });

  it("switches between the friends and requests lists", async () => {
    await renderHub();

    await fireEvent.press(screen.getByRole("tab", { name: "Requests" }));
    expect(await screen.findByText("No requests yet")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Requests" })).toBeSelected();

    await fireEvent.press(screen.getByRole("tab", { name: "Friends" }));
    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
  });

  describe("group selection", () => {
    it("picks friends and creates a group with them", async () => {
      await renderHub();

      await startSelecting();
      expect(header("0 selected")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Create group" }),
      ).toBeDisabled();

      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Piotr Zieliński/ }),
      );
      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );
      expect(header("2 selected")).toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Piotr Zieliński/ }),
      );
      expect(header("1 selected")).toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Create group · 1" }),
      );
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/new-group/details",
        params: { memberIds: "[2]" },
      });
    });

    it("starts selecting with the long-pressed friend", async () => {
      await renderHub();

      await fireEvent(
        screen.getByRole("button", { name: /^Piotr Zieliński/ }),
        "longPress",
      );

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
      expect(header("1 selected")).toBeOnTheScreen();
      expect(
        screen.getByRole("checkbox", { name: /Piotr Zieliński/ }),
      ).toBeChecked();
    });

    it("stops selecting from the close button", async () => {
      await renderHub();
      await startSelecting();

      await fireEvent.press(
        screen.getByRole("button", { name: "Cancel selection" }),
      );

      expect(header("Friends")).toBeOnTheScreen();
      expect(screen.queryByRole("checkbox")).not.toBeOnTheScreen();
    });

    it("stops selecting on the hardware back button", async () => {
      await renderHub();
      await startSelecting();

      await act(async () => DeviceEventEmitter.emit("hardwareBackPress"));

      expect(header("Friends")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /Create group/ }),
      ).not.toBeOnTheScreen();
    });

    it("stops selecting when switching to Requests", async () => {
      await renderHub();
      await startSelecting();

      await fireEvent.press(screen.getByRole("tab", { name: "Requests" }));
      await fireEvent.press(screen.getByRole("tab", { name: "Friends" }));

      expect(
        await screen.findByRole("button", { name: "Select" }),
      ).toBeOnTheScreen();
      expect(header("Friends")).toBeOnTheScreen();
    });

    it("drops friends that are no longer friends from the picks", async () => {
      const { queryClient } = await renderHub();
      await fireEvent(
        screen.getByRole("button", { name: /^Piotr Zieliński/ }),
        "longPress",
      );

      await act(async () => queryClient.setQueryData(["friends"], [anna]));

      await waitFor(() => expect(header("0 selected")).toBeOnTheScreen());
      expect(
        screen.getByRole("button", { name: "Create group" }),
      ).toBeDisabled();
    });

    it("limits a new group to 50 friends", async () => {
      const friends = Array.from({ length: 51 }, (_, index) =>
        makeFriend({
          user: makeUser({
            id: 100 + index,
            username: `user${index}`,
            firstName: "Friend",
            lastName: String(index).padStart(2, "0"),
          }),
        }),
      );
      await renderHub(friends);
      await startSelecting();

      // The list renders only its first rows, so each friend is found through the
      // search field: "@userN" lists userN first (it comes before userN0..userN9).
      for (let index = 0; index < 51; index++) {
        await fireEvent.changeText(
          screen.getByPlaceholderText("Search friends"),
          `@user${index}`,
        );
        const name = `Friend ${String(index).padStart(2, "0")}`;
        await fireEvent.press(
          screen.getByRole("checkbox", { name: new RegExp(`^${name}`) }),
        );
      }

      expect(header("50 selected")).toBeOnTheScreen();
      expect(toast).toHaveBeenCalledWith(
        "A group can start with up to 50 friends",
      );
      expect(
        screen.getByRole("checkbox", { name: /^Friend 50/ }),
      ).not.toBeChecked();
    });

    it("ends selection once a group created after it started succeeds", async () => {
      jest.useFakeTimers({ now: 1_000 });
      try {
        const { queryClient } = await renderHub();
        const createGroup = (submittedAt: number) => {
          jest.setSystemTime(submittedAt);
          return queryClient
            .getMutationCache()
            .build(queryClient, {
              mutationKey: createGroupMutationKey,
              mutationFn: async () => "created",
            })
            .execute(undefined);
        };
        await act(() => createGroup(500));

        jest.setSystemTime(2_000);
        await startSelecting();
        await act(() => createGroup(1_500));
        expect(header("0 selected")).toBeOnTheScreen();

        await act(() => createGroup(3_000));
        await waitFor(() => expect(header("Friends")).toBeOnTheScreen());
        expect(screen.queryByRole("checkbox")).not.toBeOnTheScreen();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
