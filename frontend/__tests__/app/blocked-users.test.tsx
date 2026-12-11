import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import {
  axiosError,
  axiosResponse,
  makeBlockedUser,
  makeUser,
  networkError,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import BlockedUsersScreen from "@/app/blocked-users";
import { getBlockedUsers } from "@/lib/api/blocks";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/blocks");

const ANNA = makeBlockedUser({
  user: makeUser({
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
});
const PIOTR = makeBlockedUser({
  user: makeUser({
    id: 3,
    username: "piotr",
    firstName: "Piotr",
    lastName: "Zielinski",
  }),
});

/** The list's pull-to-refresh control, as passed to the native scroll view. */
function refreshControl(): React.ReactElement<{
  onRefresh: () => Promise<void>;
}> {
  const [scrollView] = screen.root!.queryAll(
    (node) => node.props.refreshControl !== undefined,
  );
  return scrollView.props.refreshControl;
}

describe("BlockedUsersScreen", () => {
  it("shows only the header while the list loads", async () => {
    jest.mocked(getBlockedUsers).mockReturnValue(new Promise(() => {}));

    await renderWithProviders(<BlockedUsersScreen />);

    expect(
      screen.getByRole("heading", { name: "Blocked users" }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText("No blocked users")).not.toBeOnTheScreen();
  });

  it("lists the blocked users", async () => {
    jest
      .mocked(getBlockedUsers)
      .mockResolvedValue(axiosResponse([ANNA, PIOTR]));

    await renderWithProviders(<BlockedUsersScreen />);

    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(screen.getByText("Piotr Zielinski")).toBeOnTheScreen();
  });

  it("says when nobody is blocked", async () => {
    jest.mocked(getBlockedUsers).mockResolvedValue(axiosResponse([]));

    await renderWithProviders(<BlockedUsersScreen />);

    expect(await screen.findByText("No blocked users")).toBeOnTheScreen();
    expect(
      screen.getByText("People you block will show up here"),
    ).toBeOnTheScreen();
  });

  it("shows the error with a retry that loads the list", async () => {
    jest.mocked(getBlockedUsers).mockResolvedValue(axiosResponse([ANNA]));
    jest.mocked(getBlockedUsers).mockRejectedValueOnce(networkError());

    await renderWithProviders(<BlockedUsersScreen />);

    expect(
      await screen.findByText(
        "Unable to connect to the server. Please check your internet connection.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();
  });

  it("uses the server's error message", async () => {
    jest
      .mocked(getBlockedUsers)
      .mockRejectedValue(
        axiosError(500, { message: "Blocks are unavailable" }),
      );

    await renderWithProviders(<BlockedUsersScreen />);

    expect(await screen.findByText("Blocks are unavailable")).toBeOnTheScreen();
  });

  it("reloads the list when pulled down", async () => {
    jest.mocked(getBlockedUsers).mockResolvedValueOnce(axiosResponse([ANNA]));
    await renderWithProviders(<BlockedUsersScreen />);
    expect(await screen.findByText("Anna Nowak")).toBeOnTheScreen();

    jest.mocked(getBlockedUsers).mockResolvedValueOnce(axiosResponse([]));
    await act(async () => {
      await refreshControl().props.onRefresh();
    });

    await waitFor(() =>
      expect(screen.getByText("No blocked users")).toBeOnTheScreen(),
    );
    expect(getBlockedUsers).toHaveBeenCalledTimes(2);
  });

  it("goes back with the header back button", async () => {
    jest.mocked(getBlockedUsers).mockResolvedValue(axiosResponse([]));
    await renderWithProviders(<BlockedUsersScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
