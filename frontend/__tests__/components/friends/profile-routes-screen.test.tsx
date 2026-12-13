import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { ProfileRoutesScreen } from "@/components/friends/profile-routes-screen";
import { getProfileRoutes, getPublicProfile } from "@/lib/api/profiles";
import { getMe } from "@/lib/api/users";
import type { PublicProfileResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeFeedRoute,
  makeProfile,
  makePublicProfile,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createNoDelayQueryClient,
  getScrollView,
  isSpinnerShown,
} from "./friends.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/profiles");
jest.mock("@/lib/api/users");

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});

function profile(overrides: Partial<PublicProfileResponse> = {}) {
  return makePublicProfile({
    user: anna,
    ...overrides,
  } as Partial<PublicProfileResponse>);
}

const page = (routes = [makeFeedRoute()]) =>
  axiosResponse({ routes, nextCursor: null });

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ username: "anna" });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(makeProfile()));
  jest.mocked(getPublicProfile).mockResolvedValue(axiosResponse(profile()));
});

let queryClient = createNoDelayQueryClient();

// Static route map images keep a 30-minute gcTime timer, which would keep Jest running.
afterEach(() => queryClient.clear());

function renderScreen() {
  queryClient = createNoDelayQueryClient();
  return renderWithProviders(<ProfileRoutesScreen />, { queryClient });
}

describe("ProfileRoutesScreen", () => {
  it("shows the generic title and a spinner while everything loads", async () => {
    jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
    jest.mocked(getProfileRoutes).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(screen.getByRole("heading", { name: "Routes" })).toBeOnTheScreen();
    expect(isSpinnerShown()).toBe(true);
  });

  it("lists the person's routes under their name", async () => {
    jest.mocked(getProfileRoutes).mockResolvedValue(page());
    await renderScreen();

    expect(
      await screen.findByRole("button", { name: "Open route Old Town walk" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Anna's routes" }),
    ).toBeOnTheScreen();
    expect(getProfileRoutes).toHaveBeenCalledWith("anna", null);
  });

  it("names the person in the empty note", async () => {
    jest.mocked(getProfileRoutes).mockResolvedValue(page([]));
    await renderScreen();

    expect(
      await screen.findByText(
        "Routes Anna finishes and shares with you show up here",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("No routes yet")).toBeOnTheScreen();
  });

  it("uses your own wording for your profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(axiosResponse(profile({ relationship: "SELF" })));
    jest.mocked(getProfileRoutes).mockResolvedValue(page([]));
    await renderScreen();

    expect(
      await screen.findByText("Routes you mark as done show up here"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "Your routes" }),
    ).toBeOnTheScreen();
  });

  it("uses a generic empty note while the profile is unknown", async () => {
    jest.mocked(getPublicProfile).mockReturnValue(new Promise(() => {}));
    jest.mocked(getProfileRoutes).mockResolvedValue(page([]));
    await renderScreen();

    expect(
      await screen.findByText(
        "Routes they finish and share with you show up here",
      ),
    ).toBeOnTheScreen();
  });

  it("shows the unavailable card for a missing profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockRejectedValue(axiosError(404, { code: "USER_NOT_FOUND" }));
    jest.mocked(getProfileRoutes).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This profile isn't available"),
    ).toBeOnTheScreen();
  });

  it("shows the private note for a preview-only profile", async () => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValue(axiosResponse(profile({ previewOnly: true })));
    jest.mocked(getProfileRoutes).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(
      await screen.findByText("This account is private"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Become friends to see their routes"),
    ).toBeOnTheScreen();
  });

  it.each([
    ["USER_NOT_FOUND", "This profile isn't available"],
    ["PRIVATE_ACCOUNT", "This account is private"],
  ])("shows a note when the list fails with %s", async (code, title) => {
    jest
      .mocked(getPublicProfile)
      .mockResolvedValueOnce(axiosResponse(profile()))
      .mockReturnValue(new Promise(() => {}));
    jest.mocked(getProfileRoutes).mockRejectedValue(axiosError(403, { code }));
    await renderScreen();

    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  it("shows other list errors with Retry", async () => {
    jest
      .mocked(getProfileRoutes)
      .mockRejectedValue(axiosError(500, { message: "Boom" }));
    await renderScreen();

    expect(await screen.findByText("Boom")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Retry" })).toBeOnTheScreen();
  });

  it("refreshes the profile after a pull to refresh", async () => {
    jest.mocked(getProfileRoutes).mockResolvedValue(page());
    await renderScreen();
    await screen.findByRole("button", { name: "Open route Old Town walk" });
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await userEvent.setup().pullToRefresh(getScrollView());

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["profiles", "anna"],
        exact: true,
      }),
    );
    expect(getProfileRoutes).toHaveBeenCalledTimes(2);
  });
});
