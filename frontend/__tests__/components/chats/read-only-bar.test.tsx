import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { ReadOnlyBar } from "@/components/chats/read-only-bar";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  sendFriendRequest,
} from "@/lib/api/friend-requests";
import { getPublicProfile } from "@/lib/api/profiles";
import type { PublicProfileResponse } from "@/lib/types/api";
import { axiosResponse, makePublicProfile, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import { settleAsyncWork } from "./chats.helpers";

jest.mock("@/lib/api/profiles");
jest.mock("@/lib/api/friend-requests");

const NOTE = "You can still read this chat.";
const HINT = "Add Anna as a friend again to send messages.";

function profileWith(overrides: Partial<PublicProfileResponse>) {
  return makePublicProfile({
    user: makeUser({ id: 2 }),
    ...overrides,
  } as Partial<PublicProfileResponse>);
}

describe("ReadOnlyBar", () => {
  it("shows only the note while the profile is unknown (no username)", async () => {
    await renderWithProviders(<ReadOnlyBar firstName="Anna" />);

    expect(screen.getByText("You're no longer friends")).toBeOnTheScreen();
    expect(screen.getByText(NOTE)).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("offers to add the person again and sends a friend request", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(
        axiosResponse(profileWith({ relationship: "NONE", requestId: null })),
      );
    let resolveSend: (value: unknown) => void = () => {};
    jest.mocked(sendFriendRequest).mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve as (value: unknown) => void;
      }) as ReturnType<typeof sendFriendRequest>,
    );
    await renderWithProviders(<ReadOnlyBar firstName="Anna" username="anna" />);

    const add = await screen.findByRole("button", { name: "Add friend" });
    expect(getPublicProfile).toHaveBeenCalledWith("anna");
    expect(screen.getByText(`${NOTE} ${HINT}`)).toBeOnTheScreen();

    await fireEvent.press(add);
    expect(sendFriendRequest).toHaveBeenCalledWith(2);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add friend" })).toBeDisabled(),
    );

    resolveSend(axiosResponse({ outcome: "REQUEST_SENT" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add friend" })).toBeEnabled(),
    );
  });

  it("cancels a sent request", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(
        axiosResponse(
          profileWith({ relationship: "REQUESTED", requestId: 77 }),
        ),
      );
    jest
      .mocked(cancelFriendRequest)
      .mockResolvedValue(axiosResponse(undefined));
    await renderWithProviders(<ReadOnlyBar firstName="Anna" username="anna" />);

    const requested = await screen.findByRole("button", { name: "Requested" });
    expect(screen.getByHintText("Cancels your friend request")).toBe(requested);

    await fireEvent.press(requested);
    await waitFor(() => expect(cancelFriendRequest).toHaveBeenCalledWith(77));
  });

  it("accepts an incoming request", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(
        axiosResponse(profileWith({ relationship: "INCOMING", requestId: 88 })),
      );
    jest
      .mocked(acceptFriendRequest)
      .mockResolvedValue(axiosResponse(undefined));
    await renderWithProviders(<ReadOnlyBar firstName="Anna" username="anna" />);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Accept" }),
    );
    await waitFor(() => expect(acceptFriendRequest).toHaveBeenCalled());
    expect(jest.mocked(acceptFriendRequest).mock.calls[0][0]).toBe(88);
  });

  it.each(["FRIENDS", "SELF"] as const)(
    "shows no action when the relationship is %s",
    async (relationship) => {
      jest
        .mocked(getPublicProfile)
        .mockResolvedValue(
          axiosResponse(profileWith({ relationship, requestId: null })),
        );
      const { queryClient } = await renderWithProviders(
        <ReadOnlyBar firstName="Anna" username="anna" />,
      );

      await waitFor(() =>
        expect(queryClient.getQueryState(["profiles", "anna"])?.status).toBe(
          "success",
        ),
      );
      await settleAsyncWork();
      expect(screen.queryByRole("button")).not.toBeOnTheScreen();
      expect(screen.getByText(NOTE)).toBeOnTheScreen();
    },
  );

  it("refetches a fresh cached profile on mount and uses custom copy", async () => {
    let resolveProfile: () => void = () => {};
    jest.mocked(getPublicProfile).mockReturnValue(
      new Promise((resolve) => {
        resolveProfile = () =>
          resolve(
            axiosResponse(
              profileWith({ relationship: "INCOMING", requestId: 88 }),
            ),
          );
      }) as ReturnType<typeof getPublicProfile>,
    );
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      ["profiles", "anna"],
      profileWith({ relationship: "NONE" }),
    );

    await renderWithProviders(
      <ReadOnlyBar
        firstName="Anna"
        username="anna"
        note="Read only."
        addFriendHint="Add her back."
        className="pb-6"
      />,
      { queryClient },
    );

    expect(
      screen.getByRole("button", { name: "Add friend" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Read only. Add her back.")).toBeOnTheScreen();
    await act(async () => resolveProfile());
    expect(
      await screen.findByRole("button", { name: "Accept" }),
    ).toBeOnTheScreen();
    expect(getPublicProfile).toHaveBeenCalledTimes(1);
  });
});
