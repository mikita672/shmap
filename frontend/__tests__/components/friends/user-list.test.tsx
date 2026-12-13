import { fireEvent, screen } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { router, useSegments } from "expo-router";

import { UserList } from "@/components/friends/user-list";
import { getMe } from "@/lib/api/users";
import { axiosResponse, makeProfile, makeUser } from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const me = makeProfile({ id: 1, username: "jan" });
const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});
const piotr = makeUser({
  id: 3,
  username: "piotr",
  firstName: "Piotr",
  lastName: "Zieliński",
  verified: true,
});

beforeEach(() => {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
});

async function renderList(users = [anna, piotr]) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(["users", "me"], me);
  return renderWithProviders(
    <UserList
      users={users}
      emptyTitle="No friends yet"
      emptyDescription="Nothing here"
    />,
    { queryClient },
  );
}

describe("UserList", () => {
  it("lists each user with the username as subtitle", async () => {
    await renderList();

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
    expect(screen.getByText("Piotr Zieliński")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Verified account" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("No friends yet")).not.toBeOnTheScreen();
  });

  it("opens a profile in the Friends tab scope", async () => {
    jest.mocked(useSegments).mockReturnValue(["(tabs)", "friends"] as never);
    await renderList();

    await fireEvent.press(screen.getByRole("button", { name: /Anna Nowak/ }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it("opens a profile in the root scope outside the Friends tab", async () => {
    jest.mocked(useSegments).mockReturnValue(["chat", "[chatId]"] as never);
    await renderList();

    await fireEvent.press(
      screen.getByRole("button", { name: /Piotr Zieliński/ }),
    );

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/user/[username]",
      params: { username: "piotr" },
    });
  });

  it("opens your own profile screen for yourself", async () => {
    const self = makeUser({
      id: me.id,
      username: "jan",
      firstName: "Jan",
      lastName: "Kowalski",
    });
    await renderList([self]);

    await fireEvent.press(screen.getByRole("button", { name: /Jan Kowalski/ }));

    expect(router.push).toHaveBeenCalledWith("/profile");
  });

  it("shows the empty note when there are no users", async () => {
    await renderList([]);

    expect(screen.getByText("No friends yet")).toBeOnTheScreen();
    expect(screen.getByText("Nothing here")).toBeOnTheScreen();
  });
});
