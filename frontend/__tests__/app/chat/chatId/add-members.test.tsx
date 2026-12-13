import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import AddMembersScreen from "@/app/chat/[chatId]/add-members";
import { addChatMembers, getChat, getChats } from "@/lib/api/chats";
import { getFriends } from "@/lib/api/friends";
import { getMe } from "@/lib/api/users";
import {
  axiosResponse,
  makeChat,
  makeFriend,
  makeProfile,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  settleAsyncWork,
} from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/friends");
jest.mock("@/lib/api/users");

const anna = makeUser({ id: 2 });
const ola = makeUser({
  id: 3,
  username: "ola",
  firstName: "Ola",
  lastName: "Wiśniewska",
});
const kuba = makeUser({
  id: 4,
  username: "kuba",
  firstName: "Kuba",
  lastName: "Zieliński",
});
const group = makeChat({
  id: 51,
  type: "GROUP",
  name: "Weekend crew",
  members: [anna],
});

function renderScreen() {
  return renderWithProviders(<AddMembersScreen />, {
    queryClient: createChatsQueryClient(),
  });
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "51" });
  jest.mocked(getChat).mockResolvedValue(axiosResponse(group));
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile({ id: 1 })));
  jest.mocked(getChats).mockResolvedValue(axiosResponse([]));
  jest
    .mocked(getFriends)
    .mockResolvedValue(
      axiosResponse([
        makeFriend({ user: anna }),
        makeFriend({ user: ola }),
        makeFriend({ user: kuba }),
      ]),
    );
});

describe("AddMembersScreen", () => {
  // Inside the describe so it runs before the library cleanup: late query answers land in act().
  afterEach(async () => {
    await settleAsyncWork();
  });

  it("shows the group's members as already added and adds picked friends", async () => {
    jest
      .mocked(addChatMembers)
      .mockResolvedValue(
        axiosResponse({ ...group, members: [anna, ola, kuba] }),
      );
    await renderScreen();

    expect(
      await screen.findByRole("heading", { name: "Add to Weekend crew" }),
    ).toBeOnTheScreen();
    const member = await screen.findByRole("checkbox", { name: /Anna Nowak/ });
    expect(member).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();

    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Ola Wiśniewska/ }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Kuba Zieliński/ }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Kuba Zieliński/ }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", { name: /Kuba Zieliński/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    expect(addChatMembers).toHaveBeenCalledWith(51, [3, 4]);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("shows the pending label and ignores presses while adding", async () => {
    let finish: () => void = () => {};
    jest.mocked(addChatMembers).mockReturnValue(
      new Promise((resolve) => {
        finish = () =>
          resolve(axiosResponse({ ...group, members: [anna, ola] }));
      }) as ReturnType<typeof addChatMembers>,
    );
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Ola Wiśniewska/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));

    const pending = await screen.findByRole("button", { name: "Adding…" });
    expect(pending).toBeDisabled();
    await fireEvent.press(pending);
    expect(addChatMembers).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("uses a generic title until the chat loads and treats everyone but me as addable", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      screen.getByRole("heading", { name: "Add to chat" }),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole("checkbox", { name: /Anna Nowak/ }),
    ).toBeEnabled();
    await settleAsyncWork();
  });
});
