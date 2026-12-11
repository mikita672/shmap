import { act, fireEvent, screen } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";

import { SearchResultsList } from "@/components/friends/search-results-list";
import { searchUsers } from "@/lib/api/users";
import type { UserSearchResultResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeSearchResult,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { deferred, getScrollView, isSpinnerShown } from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const ola = makeSearchResult({
  user: makeUser({
    id: 7,
    username: "ola",
    firstName: "Ola",
    lastName: "Kowalczyk",
  }),
});
const ewa = makeSearchResult({
  user: makeUser({
    id: 8,
    username: "ewa",
    firstName: "Ewa",
    lastName: "Mazur",
  }),
  relationship: "FRIENDS",
});

describe("SearchResultsList", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  async function settleDebounce() {
    await act(() => jest.advanceTimersByTimeAsync(300));
  }

  it("shows a spinner while the first search runs", async () => {
    jest.mocked(searchUsers).mockReturnValue(new Promise(() => {}));
    await renderWithProviders(<SearchResultsList query="ola" />);
    await settleDebounce();

    expect(isSpinnerShown()).toBe(true);
  });

  it("searches for the trimmed query and lists the results", async () => {
    jest.mocked(searchUsers).mockResolvedValue(axiosResponse([ola, ewa]));
    await renderWithProviders(<SearchResultsList query="  o " />);
    await settleDebounce();

    expect(await screen.findByText("Ola Kowalczyk")).toBeOnTheScreen();
    expect(screen.getByText("Ewa Mazur")).toBeOnTheScreen();
    expect(searchUsers).toHaveBeenCalledWith("o");
    expect(getScrollView().props.className).toBeFalsy();
  });

  it("dims the previous results while a new search runs", async () => {
    jest.mocked(searchUsers).mockResolvedValueOnce(axiosResponse([ola]));
    const view = await renderWithProviders(<SearchResultsList query="ola" />);
    await settleDebounce();
    await screen.findByText("Ola Kowalczyk");

    const next =
      deferred<ReturnType<typeof axiosResponse<UserSearchResultResponse[]>>>();
    jest.mocked(searchUsers).mockReturnValueOnce(next.promise);
    await view.rerender(<SearchResultsList query="ewa" />);
    await settleDebounce();

    expect(screen.getByText("Ola Kowalczyk")).toBeOnTheScreen();
    expect(getScrollView().props.className).toBe("opacity-60");
  });

  it("shows a note when nobody matches", async () => {
    jest.mocked(searchUsers).mockResolvedValue(axiosResponse([]));
    await renderWithProviders(<SearchResultsList query="zzz" />);
    await settleDebounce();

    expect(await screen.findByText("No people found")).toBeOnTheScreen();
    expect(
      screen.getByText("Try another name or @username."),
    ).toBeOnTheScreen();
  });

  it("shows the error and retries", async () => {
    jest
      .mocked(searchUsers)
      .mockRejectedValueOnce(axiosError(500, { message: "Search is down" }))
      .mockResolvedValueOnce(axiosResponse([ola]));
    await renderWithProviders(<SearchResultsList query="ola" />);
    await settleDebounce();

    expect(await screen.findByText("Search is down")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Ola Kowalczyk")).toBeOnTheScreen();
  });
});
