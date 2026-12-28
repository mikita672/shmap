import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "sonner-native";

import DoneRouteScreen from "@/app/route/[routeId]/done";
import { getChat } from "@/lib/api/chats";
import { completeRoute, getRoute } from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import {
  clearRouteProgress,
  getRouteProgress,
  saveRouteProgress,
} from "@/lib/storage/route-progress";
import type { ChatResponse, RouteResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeProfile,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { makeCompletion } from "../../../components/routes/routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/users");
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const NOW = new Date(2026, 0, 15, 12, 0);
const me = makeProfile({ id: 1, username: "jan" });
const anna = makeUser({
  id: 2,
  firstName: "Anna",
  lastName: "Nowak",
  username: "anna",
});
const chat = makeChat({ id: 50, type: "DIRECT", name: null, members: [anna] });
const route = makeRoute({
  id: 300,
  chatId: 50,
  stops: [makeRouteStop({ id: 401 }), makeRouteStop({ id: 402 })],
});

interface Seed {
  route?: RouteResponse;
  chat?: ChatResponse;
  profile?: boolean;
}

function renderScreen({
  route: seededRoute = route,
  chat: seededChat = chat,
  profile = true,
}: Seed = {}) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(["routes"], { retryDelay: 0 });
  queryClient.setQueryData(["routes", 300], seededRoute);
  jest.mocked(getRoute).mockResolvedValue(axiosResponse(seededRoute));
  queryClient.setQueryData(["chats", 50], seededChat);
  jest.mocked(getChat).mockResolvedValue(axiosResponse(seededChat));
  if (profile) {
    queryClient.setQueryData(["users", "me"], me);
    jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  } else {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
  }
  return renderWithProviders(<DoneRouteScreen />, { queryClient });
}

function renderUncached() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(["routes"], { retryDelay: 0 });
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  return renderWithProviders(<DoneRouteScreen />, { queryClient });
}

function submitButton(name: string | RegExp) {
  return screen.getByRole("button", { name });
}

describe("DoneRouteScreen", () => {
  beforeEach(() => {
    // Only the clock is fake: "today" is 15 Jan 2026.
    jest.useFakeTimers({
      now: NOW,
      doNotFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "setImmediate",
        "clearImmediate",
        "nextTick",
        "queueMicrotask",
      ],
    });
    jest.mocked(useLocalSearchParams).mockReturnValue({ routeId: "300" });
  });

  afterEach(async () => {
    jest.useRealTimers();
    await clearRouteProgress();
  });

  describe("loading the route", () => {
    it("shows a spinner while the route loads", async () => {
      jest.mocked(getRoute).mockReturnValue(new Promise(() => {}));
      await renderUncached();

      expect(
        screen.getByRole("heading", { name: "Mark as done" }),
      ).toBeOnTheScreen();
      expect(
        screen.container.queryAll((node) => node.type === "ActivityIndicator"),
      ).toHaveLength(1);
    });

    it("explains that the route was deleted", async () => {
      jest
        .mocked(getRoute)
        .mockRejectedValue(
          axiosError(404, { code: "ROUTE_NOT_FOUND", message: "Not found" }),
        );
      await renderUncached();

      expect(
        await screen.findByText("This route was deleted"),
      ).toBeOnTheScreen();
      expect(getRoute).toHaveBeenCalledTimes(1);
    });

    it("shows a load error with a retry", async () => {
      jest
        .mocked(getRoute)
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Server error" }))
        .mockResolvedValue(axiosResponse({ ...route, chatId: null }));
      await renderUncached();

      expect(await screen.findByText("Server error")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(await screen.findByText("Who can see it")).toBeOnTheScreen();
    });

    it("falls back to a generic load error", async () => {
      jest.mocked(getRoute).mockRejectedValue(new Error(""));
      await renderUncached();

      expect(
        await screen.findByText("Couldn't load this route"),
      ).toBeOnTheScreen();
    });
  });

  describe("marking a route as done", () => {
    it("starts with today, everyone in the chat and friends visibility", async () => {
      await renderScreen();

      expect(
        screen.getByRole("heading", { name: "Mark as done" }),
      ).toBeOnTheScreen();
      expect(screen.getByText("Today · 15 Jan 2026")).toBeOnTheScreen();
      expect(screen.getByText("Who took part · 2")).toBeOnTheScreen();
      expect(screen.getByText("2 selected")).toBeOnTheScreen();
      expect(screen.getByRole("checkbox", { name: /You/ })).toBeChecked();
      expect(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      ).toBeChecked();
      expect(
        screen.getByRole("radio", { name: /Friends of participants/ }),
      ).toBeChecked();
      expect(
        screen.getByText(
          "Private accounts still show it only to their friends",
        ),
      ).toBeOnTheScreen();
    });

    it("saves the chosen date, participants and visibility, then goes back", async () => {
      jest
        .mocked(completeRoute)
        .mockResolvedValue(
          axiosResponse({ ...route, completion: makeCompletion() }),
        );
      await saveRouteProgress(300, [401]);
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );
      expect(screen.getByText("1 selected")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("radio", { name: /Everyone/ }));
      await fireEvent.press(screen.getByRole("button", { name: /^Date, / }));
      const [{ onValueChange }] = jest.mocked(DateTimePickerAndroid.open).mock
        .calls[0];
      await act(async () =>
        onValueChange?.({} as never, new Date(2026, 0, 12)),
      );
      expect(screen.getByText("12 Jan 2026")).toBeOnTheScreen();

      await fireEvent.press(submitButton("Mark as done"));

      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(completeRoute).toHaveBeenCalledWith(300, {
        finishedOn: "2026-01-12",
        participantIds: [1],
        visibility: "EVERYONE",
      });
      await expect(getRouteProgress(300)).resolves.toBeNull();
    });

    it("adds a participant back after removing them", async () => {
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );
      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );

      expect(screen.getByText("2 selected")).toBeOnTheScreen();
      expect(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      ).toBeChecked();
    });

    it("needs at least one participant", async () => {
      await renderScreen();

      await fireEvent.press(screen.getByRole("checkbox", { name: /You/ }));
      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );

      expect(screen.getByText("0 selected")).toBeOnTheScreen();
      expect(submitButton("Mark as done")).toBeDisabled();
    });

    it("locks the form while saving", async () => {
      jest.mocked(completeRoute).mockReturnValue(new Promise(() => {}));
      await renderScreen();

      await fireEvent.press(submitButton("Mark as done"));

      expect(
        await screen.findByRole("button", { name: "Saving…" }),
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: /Everyone/ })).toBeDisabled();
      expect(screen.getByRole("button", { name: /^Date, / })).toBeDisabled();
    });

    it("stays on the screen when saving fails", async () => {
      jest
        .mocked(completeRoute)
        .mockRejectedValue(axiosError(400, { message: "Too few stops" }));
      await renderScreen();

      await fireEvent.press(submitButton("Mark as done"));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Too few stops"),
      );
      expect(router.back).not.toHaveBeenCalled();
      expect(submitButton("Mark as done")).toBeEnabled();
    });

    it.each([
      ["the route has no chat", { route: { ...route, chatId: null } }],
      ["my profile is not loaded", { profile: false }],
    ])("lists no participants when %s", async (_label, seed: Seed) => {
      await renderScreen(seed);

      expect(screen.queryByText(/Who took part/)).not.toBeOnTheScreen();
      expect(submitButton("Mark as done")).toBeDisabled();
    });
  });

  describe("editing a finished route", () => {
    const leaver = makeUser({
      id: 9,
      firstName: "Ola",
      lastName: "Lis",
      username: "ola",
    });
    const finished = {
      ...route,
      completion: makeCompletion({
        finishedOn: "2026-01-10",
        visibility: "PARTICIPANTS",
        effectiveVisibility: "PARTICIPANTS",
        participants: [makeUser({ id: 1 }), leaver],
      }),
    };

    it("starts from the saved details", async () => {
      await renderScreen({ route: finished });

      expect(
        screen.getByRole("heading", { name: "Edit details" }),
      ).toBeOnTheScreen();
      expect(screen.getByText("10 Jan 2026")).toBeOnTheScreen();
      expect(screen.getByText("Who took part · 3")).toBeOnTheScreen();
      expect(screen.getByText("2 selected")).toBeOnTheScreen();
      expect(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      ).not.toBeChecked();
      expect(screen.getByRole("checkbox", { name: /Ola Lis/ })).toBeChecked();
      expect(screen.getByText("Left the chat")).toBeOnTheScreen();
      expect(
        screen.getByRole("radio", { name: /Only participants/ }),
      ).toBeChecked();
    });

    it("saves the edited details", async () => {
      jest.mocked(completeRoute).mockResolvedValue(axiosResponse(finished));
      await saveRouteProgress(300, [401]);
      await renderScreen({ route: finished });

      await fireEvent.press(
        screen.getByRole("checkbox", { name: /Anna Nowak/ }),
      );
      await fireEvent.press(submitButton("Save"));

      await waitFor(() => expect(router.back).toHaveBeenCalled());
      expect(completeRoute).toHaveBeenCalledWith(300, {
        finishedOn: "2026-01-10",
        participantIds: [1, 2, 9],
        visibility: "PARTICIPANTS",
      });
      await expect(getRouteProgress(300)).resolves.toEqual([401]);
    });
  });
});
