import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { RouteMessage } from "@/components/chats/route-message";
import { getRoute } from "@/lib/api/routes";
import { axiosError, axiosResponse, makeRoute } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

import { createChatsQueryClient, ioniconGlyph } from "./chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/routes");

const props = { text: "Join us", time: "10:00", isMine: false };

describe("RouteMessage", () => {
  it("shows a deleted card without loading when the route id is gone", async () => {
    await renderWithProviders(
      <RouteMessage {...props} route={{ id: null, name: "Old Town walk" }} />,
    );

    expect(screen.getByText("This route was deleted")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(getRoute).not.toHaveBeenCalled();
  });

  it("shows a loading card that opens the route, then the loaded route", async () => {
    let resolveRoute: () => void = () => {};
    jest.mocked(getRoute).mockReturnValue(
      new Promise((resolve) => {
        resolveRoute = () =>
          resolve(
            axiosResponse(makeRoute({ name: "Old Town walk (renamed)" })),
          );
      }) as ReturnType<typeof getRoute>,
    );
    await renderWithProviders(
      <RouteMessage {...props} route={{ id: 300, name: "Old Town walk" }} />,
    );

    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(
      screen.queryByText(ioniconGlyph("map-outline")),
    ).not.toBeOnTheScreen();
    await act(async () => resolveRoute());
    expect(
      await screen.findByText("Old Town walk (renamed)"),
    ).toBeOnTheScreen();
    expect(screen.getByText("No stops yet · Walking")).toBeOnTheScreen();
    expect(screen.getByText("Join us")).toBeOnTheScreen();
    expect(getRoute).toHaveBeenCalledWith(300);

    await fireEvent.press(screen.getByHintText("Opens the route"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/route/[routeId]",
      params: { routeId: "300" },
    });
  });

  it("shows the deleted card when the route no longer exists", async () => {
    jest.mocked(getRoute).mockRejectedValue(
      axiosError(404, {
        code: "ROUTE_NOT_FOUND",
        message: "Route not found",
      }),
    );
    await renderWithProviders(
      <RouteMessage {...props} route={{ id: 300, name: "Old Town walk" }} />,
    );

    expect(await screen.findByText("This route was deleted")).toBeOnTheScreen();
    expect(screen.queryByHintText("Opens the route")).not.toBeOnTheScreen();
    expect(getRoute).toHaveBeenCalledTimes(1);
  });

  it("shows the error card after other failures, still opening the route", async () => {
    jest
      .mocked(getRoute)
      .mockRejectedValue(axiosError(500, { message: "Boom" }));
    await renderWithProviders(
      <RouteMessage
        {...props}
        isMine
        route={{ id: 300, name: "Old Town walk" }}
      />,
      { queryClient: createChatsQueryClient() },
    );

    expect(
      await screen.findByText(ioniconGlyph("map-outline")),
    ).toBeOnTheScreen();
    expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
    expect(getRoute).toHaveBeenCalledTimes(3);
    expect(screen.getByHintText("Opens the route")).toBeOnTheScreen();
  });
});
