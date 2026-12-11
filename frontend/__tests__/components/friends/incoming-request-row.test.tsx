import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";
import { toast } from "sonner-native";

import { IncomingRequestRow } from "@/components/friends/incoming-request-row";
import {
  acceptFriendRequest,
  declineFriendRequest,
} from "@/lib/api/friend-requests";
import {
  axiosError,
  axiosResponse,
  makeFriendRequest,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const request = makeFriendRequest({
  id: 10,
  user: makeUser({
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
  mutualFriendsCount: 2,
});

describe("IncomingRequestRow", () => {
  it("shows the sender with the mutual friends count", async () => {
    await renderWithProviders(<IncomingRequestRow request={request} />);

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("2 mutual friends")).toBeOnTheScreen();
  });

  it("shows the username when there are no mutual friends", async () => {
    await renderWithProviders(
      <IncomingRequestRow request={{ ...request, mutualFriendsCount: 0 }} />,
    );

    expect(screen.getByText("@anna")).toBeOnTheScreen();
  });

  it("opens the sender's profile in the Friends tab", async () => {
    await renderWithProviders(<IncomingRequestRow request={request} />);

    await fireEvent.press(screen.getByRole("button", { name: /^Anna Nowak/ }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it("accepts the request and disables the row until the server answers", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(acceptFriendRequest).mockReturnValue(pending.promise);
    const { queryClient } = await renderWithProviders(
      <IncomingRequestRow request={request} />,
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await fireEvent.press(
      screen.getByRole("button", { name: "Accept Anna Nowak" }),
    );

    expect(jest.mocked(acceptFriendRequest).mock.calls[0][0]).toBe(10);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Decline Anna Nowak" }),
    ).toBeDisabled();

    await act(async () => pending.resolve(axiosResponse(undefined)));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      ).toBeEnabled(),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["friend-requests"] });
  });

  it("declines the request and disables the row until the server answers", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(declineFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(<IncomingRequestRow request={request} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Decline Anna Nowak" }),
    );

    expect(declineFriendRequest).toHaveBeenCalledWith(10);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Decline Anna Nowak" }),
    ).toBeDisabled();

    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Decline Anna Nowak" }),
      ).toBeEnabled(),
    );
  });

  it("shows a toast when accepting fails", async () => {
    jest
      .mocked(acceptFriendRequest)
      .mockRejectedValue(axiosError(500, { message: "Server is down" }));
    await renderWithProviders(<IncomingRequestRow request={request} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Accept Anna Nowak" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Server is down"),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      ).toBeEnabled(),
    );
  });
});
