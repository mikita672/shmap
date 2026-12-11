import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";

import { SentRequestRow } from "@/components/friends/sent-request-row";
import { cancelFriendRequest } from "@/lib/api/friend-requests";
import { axiosResponse, makeFriendRequest, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const request = makeFriendRequest({
  id: 11,
  user: makeUser({
    id: 3,
    username: "piotr",
    firstName: "Piotr",
    lastName: "Wiśniewski",
    verified: true,
  }),
  mutualFriendsCount: 4,
});

describe("SentRequestRow", () => {
  it("shows the receiver with the username as subtitle", async () => {
    await renderWithProviders(<SentRequestRow request={request} />);

    expect(screen.getByText("Piotr Wiśniewski")).toBeOnTheScreen();
    expect(screen.getByText("@piotr")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Verified account" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "Cancel request to Piotr Wiśniewski",
      }),
    ).toHaveTextContent("Cancel");
  });

  it("opens the receiver's profile", async () => {
    await renderWithProviders(<SentRequestRow request={request} />);

    await fireEvent.press(
      screen.getByRole("button", { name: /^Piotr Wiśniewski/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "piotr" },
    });
  });

  it("cancels the request and stays disabled until the server answers", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(cancelFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(<SentRequestRow request={request} />);
    const cancel = () =>
      screen.getByRole("button", {
        name: "Cancel request to Piotr Wiśniewski",
      });

    await fireEvent.press(cancel());

    expect(cancelFriendRequest).toHaveBeenCalledWith(11);
    await waitFor(() => expect(cancel()).toBeDisabled());

    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(cancel()).toBeEnabled());
  });
});
