import { RefreshControl as NativeRefreshControl } from "react-native";
import { act, screen } from "@testing-library/react-native";

import { BlockedUsersList } from "@/components/settings/blocked-users-list";
import { makeBlockedUser, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

jest.mock("@/lib/api/blocks");

// React Native's Jest RefreshControl mock keeps its last instance in `latestRef`.
function refreshControl() {
  return (
    NativeRefreshControl as unknown as {
      latestRef: {
        props: { refreshing: boolean; onRefresh: () => Promise<void> };
      };
    }
  ).latestRef.props;
}

const BLOCKED = [
  makeBlockedUser({
    user: makeUser({
      id: 2,
      firstName: "Anna",
      lastName: "Nowak",
      username: "anna",
    }),
  }),
  makeBlockedUser({
    user: makeUser({
      id: 3,
      firstName: "Piotr",
      lastName: "Wiśniewski",
      username: "piotr",
    }),
  }),
];

describe("BlockedUsersList", () => {
  it("lists every blocked user", async () => {
    await renderWithProviders(
      <BlockedUsersList blockedUsers={BLOCKED} onRefresh={jest.fn()} />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("Piotr Wiśniewski")).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: /^Unblock / })).toHaveLength(
      2,
    );
    expect(screen.queryByText("No blocked users")).not.toBeOnTheScreen();
  });

  it("shows an empty note when nobody is blocked", async () => {
    await renderWithProviders(
      <BlockedUsersList blockedUsers={[]} onRefresh={jest.fn()} />,
    );

    expect(screen.getByText("No blocked users")).toBeOnTheScreen();
    expect(
      screen.getByText("People you block will show up here"),
    ).toBeOnTheScreen();
  });

  it("refreshes on pull and shows the spinner until the refresh settles", async () => {
    let finish!: () => void;
    const onRefresh = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    await renderWithProviders(
      <BlockedUsersList blockedUsers={BLOCKED} onRefresh={onRefresh} />,
    );
    expect(refreshControl().refreshing).toBe(false);

    let pending!: Promise<void>;
    await act(async () => {
      pending = refreshControl().onRefresh();
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(refreshControl().refreshing).toBe(true);

    await act(async () => {
      finish();
      await pending;
    });
    expect(refreshControl().refreshing).toBe(false);
  });
});
