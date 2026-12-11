import { fireEvent, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import NewGroupScreen from "@/app/new-group/index";
import { getFriends } from "@/lib/api/friends";
import { axiosResponse, makeFriend, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friends");

const anna = makeUser({ id: 2 });
const ola = makeUser({
  id: 3,
  username: "ola",
  firstName: "Ola",
  lastName: "Wiśniewska",
});

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  jest
    .mocked(getFriends)
    .mockResolvedValue(
      axiosResponse([makeFriend({ user: anna }), makeFriend({ user: ola })]),
    );
});

describe("NewGroupScreen", () => {
  it("needs at least one friend before going on", async () => {
    await renderWithProviders(<NewGroupScreen />);

    expect(
      screen.getByRole("heading", { name: "New group" }),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole("checkbox", { name: /Anna Nowak/ }),
    ).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("passes the picked friends to the details step", async () => {
    await renderWithProviders(<NewGroupScreen />);

    await fireEvent.press(
      await screen.findByRole("checkbox", { name: /Ola Wiśniewska/ }),
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
    await fireEvent.press(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/new-group/details",
      params: { memberIds: "[3]" },
    });
  });

  it("starts with the friends passed in the link selected", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ memberIds: "[2]" });
    await renderWithProviders(<NewGroupScreen />);

    expect(
      await screen.findByRole("checkbox", { name: /Anna Nowak/ }),
    ).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/new-group/details",
      params: { memberIds: "[2]" },
    });
  });
});
