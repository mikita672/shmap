import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { Keyboard } from "react-native";
import { router } from "expo-router";
import type { AxiosResponse } from "axios";
import { toast } from "sonner-native";

import { SuggestionRow } from "@/components/friends/suggestion-row";
import {
  cancelFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { dismissFriendSuggestion } from "@/lib/api/friend-suggestions";
import type {
  FriendSuggestionResponse,
  SendFriendRequestResponse,
} from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeFriendRequest,
  makeFriendSuggestion,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import { deferred } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friend-suggestions");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const user = makeUser({
  id: 8,
  username: "kasia",
  firstName: "Kasia",
  lastName: "Lewandowska",
});
const suggestion = makeFriendSuggestion({ user, mutualFriendsCount: 3 });

describe("SuggestionRow", () => {
  it("shows the suggestion with its mutual friends count", async () => {
    await renderWithProviders(<SuggestionRow suggestion={suggestion} />);

    expect(screen.getByText("Kasia Lewandowska")).toBeOnTheScreen();
    expect(screen.getByText("3 mutual friends")).toBeOnTheScreen();
  });

  it("dismisses the keyboard and opens the profile on press", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderWithProviders(<SuggestionRow suggestion={suggestion} />);

    await fireEvent.press(
      screen.getByRole("button", { name: /^Kasia Lewandowska/ }),
    );

    expect(dismiss).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "kasia" },
    });
  });

  it("sends a friend request and disables the row while it is pending", async () => {
    const pending = deferred<AxiosResponse<SendFriendRequestResponse>>();
    jest.mocked(sendFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(<SuggestionRow suggestion={suggestion} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Add Kasia Lewandowska" }),
    );

    expect(sendFriendRequest).toHaveBeenCalledWith(8);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add Kasia Lewandowska" }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Dismiss Kasia Lewandowska" }),
    ).toBeDisabled();

    await act(async () =>
      pending.resolve(
        axiosResponse({ outcome: "REQUEST_SENT", requestId: 40 }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add Kasia Lewandowska" }),
      ).toBeEnabled(),
    );
  });

  it("dismisses the suggestion and removes it from the cached list", async () => {
    jest
      .mocked(dismissFriendSuggestion)
      .mockResolvedValue(axiosResponse(undefined));
    const other = makeFriendSuggestion({
      user: makeUser({ id: 9, username: "ewa" }),
    });
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<FriendSuggestionResponse[]>(
      ["friend-suggestions"],
      [suggestion, other],
    );
    await renderWithProviders(<SuggestionRow suggestion={suggestion} />, {
      queryClient,
    });

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss Kasia Lewandowska" }),
    );

    expect(jest.mocked(dismissFriendSuggestion).mock.calls[0][0]).toBe(8);
    await waitFor(() =>
      expect(queryClient.getQueryData(["friend-suggestions"])).toEqual([other]),
    );
  });

  it("shows a toast when dismissing fails", async () => {
    jest
      .mocked(dismissFriendSuggestion)
      .mockRejectedValue(axiosError(500, { message: "Try again later" }));
    await renderWithProviders(<SuggestionRow suggestion={suggestion} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Dismiss Kasia Lewandowska" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Try again later"),
    );
  });

  it("shows Requested for a sent request and cancels it", async () => {
    const pending = deferred<AxiosResponse<void>>();
    jest.mocked(cancelFriendRequest).mockReturnValue(pending.promise);
    await renderWithProviders(
      <SuggestionRow
        suggestion={suggestion}
        sentRequest={makeFriendRequest({ id: 41, user })}
      />,
    );
    const requested = () =>
      screen.getByRole("button", {
        name: "Cancel request to Kasia Lewandowska",
      });

    expect(requested()).toHaveTextContent("Requested");
    expect(
      screen.queryByRole("button", { name: "Dismiss Kasia Lewandowska" }),
    ).not.toBeOnTheScreen();

    await fireEvent.press(requested());

    expect(cancelFriendRequest).toHaveBeenCalledWith(41);
    await waitFor(() => expect(requested()).toBeDisabled());
    await act(async () => pending.resolve(axiosResponse(undefined)));
    await waitFor(() => expect(requested()).toBeEnabled());
  });
});
