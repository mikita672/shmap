import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import ChatRoutesScreen from "@/app/chat/[chatId]/routes";
import { getChat } from "@/lib/api/chats";
import { createRoute, getChatRoutes } from "@/lib/api/routes";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeRoute,
  makeRouteSummary,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import {
  createChatsQueryClient,
  isSpinnerShown,
  pullToRefresh,
  settleAsyncWork,
} from "../../../components/chats/chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/chats");
jest.mock("@/lib/api/routes");

const planned = makeRouteSummary({ id: 300, name: "Old Town walk" });
const done = makeRouteSummary({
  id: 301,
  name: "Park loop",
  finishedOn: "2026-01-10",
});

function renderScreen() {
  return renderWithProviders(<ChatRoutesScreen />, {
    queryClient: createChatsQueryClient(),
  });
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ chatId: "51" });
  jest
    .mocked(getChat)
    .mockResolvedValue(
      axiosResponse(makeChat({ id: 51, type: "GROUP", name: "Weekend crew" })),
    );
  jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([planned, done]));
});

describe("ChatRoutesScreen", () => {
  it("shows a spinner while routes load", async () => {
    jest.mocked(getChatRoutes).mockReturnValue(new Promise(() => {}));
    const { queryClient } = await renderScreen();

    expect(screen.getByRole("heading", { name: "Routes" })).toBeOnTheScreen();
    expect(isSpinnerShown()).toBe(true);
    await waitFor(() =>
      expect(queryClient.getQueryState(["chats", 51])?.status).toBe("success"),
    );
    await settleAsyncWork();
    expect(isSpinnerShown()).toBe(true);
  });

  it("shows the load error and retries", async () => {
    jest
      .mocked(getChatRoutes)
      .mockRejectedValueOnce(
        axiosError(404, { code: "CHAT_NOT_FOUND", message: "Chat not found" }),
      );
    await renderScreen();

    expect(await screen.findByText("Chat not found")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Old Town walk")).toBeOnTheScreen();
  });

  it("lists planned and done routes and opens one", async () => {
    await renderScreen();

    expect(await screen.findByText("Planned · 1")).toBeOnTheScreen();
    expect(screen.getByText("Done · 1")).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Park loop" }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/route/[routeId]",
      params: { routeId: "301" },
    });
  });

  it("refreshes the routes on pull to refresh", async () => {
    await renderScreen();
    await screen.findByText("Old Town walk");
    jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([planned]));

    const { finished } = await pullToRefresh();
    await finished;

    await waitFor(() =>
      expect(screen.queryByText("Park loop")).not.toBeOnTheScreen(),
    );
    expect(getChatRoutes).toHaveBeenCalledTimes(2);
  });

  it("creates a new route and opens it", async () => {
    jest
      .mocked(createRoute)
      .mockResolvedValue(axiosResponse(makeRoute({ id: 900, chatId: 51 })));
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: "New route" }),
    );
    expect(screen.getByText("New shared route")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Everyone in Weekend crew can add places and change the route.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Name"), "Night walk");
    await fireEvent.press(screen.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]",
        params: { routeId: "900" },
      }),
    );
    expect(createRoute).toHaveBeenCalledWith(51, {
      name: "Night walk",
      travelMode: "WALKING",
      message: undefined,
    });
    expect(screen.queryByText("New shared route")).not.toBeOnTheScreen();
  });

  it("closes the new-route popup on cancel", async () => {
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: "New route" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText("New shared route")).not.toBeOnTheScreen();
    expect(createRoute).not.toHaveBeenCalled();
  });

  it("starts the first route from the empty state", async () => {
    jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([]));
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: /Start shared route/ }),
    );

    expect(screen.getByText("New shared route")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "New route" }),
    ).not.toBeOnTheScreen();
  });

  it("does not offer new routes in a read-only chat", async () => {
    jest
      .mocked(getChat)
      .mockResolvedValue(axiosResponse(makeChat({ id: 51, canSend: false })));
    jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([]));
    const { queryClient } = await renderScreen();

    expect(
      await screen.findByRole("button", { name: /Start shared route/ }),
    ).toBeDisabled();
    await waitFor(() =>
      expect(queryClient.getQueryState(["chats", 51])?.status).toBe("success"),
    );
    await settleAsyncWork();
    expect(
      screen.getByRole("button", { name: /Start shared route/ }),
    ).toBeDisabled();
  });

  it("waits for the chat before offering new routes", async () => {
    jest.mocked(getChat).mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(await screen.findByText("Old Town walk")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "New route" }),
    ).not.toBeOnTheScreen();
  });
});
