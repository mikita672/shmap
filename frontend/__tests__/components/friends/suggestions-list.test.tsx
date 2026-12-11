import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";

import { SuggestionsList } from "@/components/friends/suggestions-list";
import { getSentRequests } from "@/lib/api/friend-requests";
import { getFriendSuggestions } from "@/lib/api/friend-suggestions";
import {
  axiosError,
  axiosResponse,
  makeFriendRequest,
  makeFriendSuggestion,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { getScrollView, isSpinnerShown } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/friend-requests");
jest.mock("@/lib/api/friend-suggestions");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const kasia = makeUser({
  id: 8,
  username: "kasia",
  firstName: "Kasia",
  lastName: "Lewandowska",
});
const marek = makeUser({
  id: 9,
  username: "marek",
  firstName: "Marek",
  lastName: "Wójcik",
});

beforeEach(() => {
  jest.mocked(getSentRequests).mockResolvedValue(axiosResponse([]));
});

describe("SuggestionsList", () => {
  it("shows a spinner while suggestions load", async () => {
    jest.mocked(getFriendSuggestions).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderWithProviders(<SuggestionsList />);
    await waitFor(() =>
      expect(
        queryClient.getQueryState(["friend-requests", "sent"])?.status,
      ).toBe("success"),
    );

    expect(isSpinnerShown()).toBe(true);
  });

  it("lists suggestions under a header", async () => {
    jest
      .mocked(getFriendSuggestions)
      .mockResolvedValue(
        axiosResponse([
          makeFriendSuggestion({ user: kasia }),
          makeFriendSuggestion({ user: marek }),
        ]),
      );
    await renderWithProviders(<SuggestionsList />);

    expect(
      await screen.findByRole("heading", { name: "Suggestions" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Add Kasia Lewandowska" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Add Marek Wójcik" }),
    ).toBeOnTheScreen();
  });

  it("shows Requested for suggestions you already sent a request to", async () => {
    jest
      .mocked(getFriendSuggestions)
      .mockResolvedValue(
        axiosResponse([
          makeFriendSuggestion({ user: kasia }),
          makeFriendSuggestion({ user: marek }),
        ]),
      );
    jest
      .mocked(getSentRequests)
      .mockResolvedValue(
        axiosResponse([makeFriendRequest({ id: 41, user: marek })]),
      );
    await renderWithProviders(<SuggestionsList />);

    expect(
      await screen.findByRole("button", {
        name: "Cancel request to Marek Wójcik",
      }),
    ).toHaveTextContent("Requested");
    expect(
      screen.getByRole("button", { name: "Add Kasia Lewandowska" }),
    ).toBeOnTheScreen();
  });

  it("shows an empty note without a header", async () => {
    jest.mocked(getFriendSuggestions).mockResolvedValue(axiosResponse([]));
    await renderWithProviders(<SuggestionsList />);

    expect(await screen.findByText("No suggestions yet")).toBeOnTheScreen();
    expect(
      screen.queryByRole("heading", { name: "Suggestions" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the error and retries", async () => {
    jest
      .mocked(getFriendSuggestions)
      .mockRejectedValueOnce(axiosError(500, { message: "No suggestions now" }))
      .mockResolvedValueOnce(
        axiosResponse([makeFriendSuggestion({ user: kasia })]),
      );
    await renderWithProviders(<SuggestionsList />);

    expect(await screen.findByText("No suggestions now")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Kasia Lewandowska")).toBeOnTheScreen();
  });

  it("refetches suggestions on pull to refresh", async () => {
    jest.mocked(getFriendSuggestions).mockResolvedValueOnce(axiosResponse([]));
    await renderWithProviders(<SuggestionsList />);
    await screen.findByText("No suggestions yet");
    jest
      .mocked(getFriendSuggestions)
      .mockResolvedValueOnce(
        axiosResponse([makeFriendSuggestion({ user: kasia })]),
      );

    await userEvent.setup().pullToRefresh(getScrollView());

    expect(await screen.findByText("Kasia Lewandowska")).toBeOnTheScreen();
    await waitFor(() =>
      expect(getScrollView().props.refreshControl.props.refreshing).toBe(false),
    );
  });
});
