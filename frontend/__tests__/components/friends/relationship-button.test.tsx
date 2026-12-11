import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import type { AxiosResponse } from "axios";

import { RelationshipButton } from "@/components/friends/relationship-button";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import type { SendFriendRequestResponse } from "@/lib/types/api";
import { axiosResponse, makePublicProfile, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

jest.mock("@/lib/api/friend-requests");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const user = makeUser({ id: 5, username: "marek", firstName: "Marek" });

describe("RelationshipButton", () => {
  it("sends a friend request to a stranger and is disabled while pending", async () => {
    const pending = deferred<AxiosResponse<SendFriendRequestResponse>>();
    jest.mocked(sendFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <RelationshipButton
        profile={makePublicProfile({
          user,
          relationship: "NONE",
          requestId: null,
        })}
      />,
    );
    const button = () => screen.getByRole("button", { name: "Add friend" });

    await fireEvent.press(button());

    expect(sendFriendRequest).toHaveBeenCalledWith(5);
    await waitFor(() => expect(button()).toBeDisabled());
    await act(async () =>
      pending.resolve(
        axiosResponse({ outcome: "REQUEST_SENT", requestId: 50 }),
      ),
    );
    await waitFor(() => expect(button()).toBeEnabled());
  });

  it("cancels a sent request from Requested", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(cancelFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <RelationshipButton
        profile={makePublicProfile({
          user,
          relationship: "REQUESTED",
          requestId: 51,
        })}
      />,
    );
    const button = () => screen.getByRole("button", { name: "Requested" });
    expect(screen.getByHintText("Cancels your friend request")).toBe(button());

    await fireEvent.press(button());

    expect(cancelFriendRequest).toHaveBeenCalledWith(51);
    await waitFor(() => expect(button()).toBeDisabled());
    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(button()).toBeEnabled());
  });

  it("accepts an incoming request", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(acceptFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <RelationshipButton
        profile={makePublicProfile({
          user,
          relationship: "INCOMING",
          requestId: 52,
        })}
      />,
    );
    const button = () => screen.getByRole("button", { name: "Accept" });

    await fireEvent.press(button());

    expect(jest.mocked(acceptFriendRequest).mock.calls[0][0]).toBe(52);
    await waitFor(() => expect(button()).toBeDisabled());
    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(button()).toBeEnabled());
  });

  it.each(["FRIENDS", "SELF"] as const)(
    "renders nothing for %s",
    async (relationship) => {
      await renderWithProviders(
        <RelationshipButton
          profile={makePublicProfile({ user, relationship, requestId: null })}
        />,
      );

      expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    },
  );
});
