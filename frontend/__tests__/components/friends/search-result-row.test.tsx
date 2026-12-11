import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { Keyboard } from "react-native";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";
import { toast } from "sonner-native";

import { SearchResultRow } from "@/components/friends/search-result-row";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import type { SendFriendRequestResponse } from "@/lib/types/api";
import { axiosResponse, makeSearchResult, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const user = makeUser({
  id: 7,
  username: "ola",
  firstName: "Ola",
  lastName: "Kowalczyk",
});

describe("SearchResultRow", () => {
  it("dismisses the keyboard and opens the profile on press", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderWithProviders(
      <SearchResultRow result={makeSearchResult({ user })} />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: /^Ola Kowalczyk/ }),
    );

    expect(dismiss).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "ola" },
    });
  });

  it("shows the mutual friends count, or the username without any", async () => {
    const view = await renderWithProviders(
      <SearchResultRow
        result={makeSearchResult({ user, mutualFriendsCount: 1 })}
      />,
    );
    expect(screen.getByText("1 mutual friend")).toBeOnTheScreen();

    await view.rerender(
      <SearchResultRow
        result={makeSearchResult({ user, mutualFriendsCount: 0 })}
      />,
    );
    expect(screen.getByText("@ola")).toBeOnTheScreen();
  });

  it("sends a request to a stranger and disables Add while it is pending", async () => {
    const pending = deferred<AxiosResponse<SendFriendRequestResponse>>();
    jest.mocked(sendFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <SearchResultRow result={makeSearchResult({ user })} />,
    );
    const add = () => screen.getByRole("button", { name: "Add Ola Kowalczyk" });

    await fireEvent.press(add());

    expect(sendFriendRequest).toHaveBeenCalledWith(7);
    await waitFor(() => expect(add()).toBeDisabled());

    await act(async () =>
      pending.resolve(
        axiosResponse({ outcome: "REQUEST_SENT", requestId: 30 }),
      ),
    );
    await waitFor(() => expect(add()).toBeEnabled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows a toast when sending makes you friends right away", async () => {
    jest
      .mocked(sendFriendRequest)
      .mockResolvedValue(
        axiosResponse({ outcome: "BECAME_FRIENDS", requestId: null }),
      );
    await renderWithProviders(
      <SearchResultRow result={makeSearchResult({ user })} />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Add Ola Kowalczyk" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("You're now friends"),
    );
  });

  it("cancels a sent request from the Requested button", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(cancelFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <SearchResultRow
        result={makeSearchResult({
          user,
          relationship: "REQUESTED",
          requestId: 31,
        })}
      />,
    );
    const requested = () =>
      screen.getByRole("button", { name: "Cancel request to Ola Kowalczyk" });
    expect(requested()).toHaveTextContent("Requested");

    await fireEvent.press(requested());

    expect(cancelFriendRequest).toHaveBeenCalledWith(31);
    await waitFor(() => expect(requested()).toBeDisabled());
    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(requested()).toBeEnabled());
  });

  it("accepts an incoming request", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(acceptFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <SearchResultRow
        result={makeSearchResult({
          user,
          relationship: "INCOMING",
          requestId: 32,
        })}
      />,
    );
    const accept = () =>
      screen.getByRole("button", { name: "Accept Ola Kowalczyk" });

    await fireEvent.press(accept());

    expect(jest.mocked(acceptFriendRequest).mock.calls[0][0]).toBe(32);
    await waitFor(() => expect(accept()).toBeDisabled());
    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(accept()).toBeEnabled());
  });

  it("shows a Friends label for friends", async () => {
    await renderWithProviders(
      <SearchResultRow
        result={makeSearchResult({ user, relationship: "FRIENDS" })}
      />,
    );

    expect(screen.getByText("Friends")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: /Add|Accept|Cancel/ }),
    ).not.toBeOnTheScreen();
  });
});
