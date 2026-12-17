import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { toast } from "sonner-native";

import { AddToRoutePopup } from "@/components/routes/add-to-route-popup";
import { addRouteStop, createRoute, getChatRoutes } from "@/lib/api/routes";
import { takeRouteFocus } from "@/lib/route-focus";
import type { ChatPlace } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makePlace,
  makeRoute,
  makeRouteStop,
  makeRouteSummary,
  makeUser,
  networkError,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { requestPopupClose } from "./routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

beforeEach(() => {
  jest.mocked(Crypto.randomUUID).mockReturnValue("client-1");
});

const anna = makeUser({ id: 2, firstName: "Anna" });
const chat = makeChat({ id: 50, type: "DIRECT", name: null, members: [anna] });
const place = makePlace({
  name: "Palace of Culture",
  latitude: 52.23,
  longitude: 21.0,
});

const oldTown = makeRouteSummary({
  id: 300,
  name: "Old Town walk",
  stopCount: 2,
});
const foodTour = makeRouteSummary({ id: 301, name: "Food tour", stopCount: 1 });
const finished = makeRouteSummary({
  id: 302,
  name: "Last summer",
  finishedOn: "2025-08-01",
});

function renderPopup(placeProp: ChatPlace | null = place) {
  const queryClient = createTestQueryClient();
  // useChatRoutes retries itself; keep its retries instant.
  queryClient.setQueryDefaults(["chats"], { retryDelay: 0 });
  const onClose = jest.fn();
  const view = renderWithProviders(
    <AddToRoutePopup chat={chat} place={placeProp} visible onClose={onClose} />,
    { queryClient },
  );
  return { view, onClose };
}

function row(name: string) {
  return screen.getByRole("button", { name: `Add to ${name}` });
}

function newRouteRow() {
  return screen.getByRole("button", { name: "New route with this place" });
}

function closeButton() {
  return screen.getByRole("button", { name: "Close" });
}

/** The "Open" action of the last toast of a kind. */
function toastAction(kind: "success" | "error" | "warning") {
  const calls = jest.mocked(toast[kind]).mock.calls as unknown as [
    string,
    { action: { onClick: () => void } },
  ][];
  return calls[calls.length - 1][1].action;
}

async function createNewRoute(name = "Food walk") {
  await fireEvent.press(newRouteRow());
  await fireEvent.changeText(screen.getByLabelText("Name"), name);
  await fireEvent.press(screen.getByRole("button", { name: "Create and add" }));
}

describe("AddToRoutePopup", () => {
  afterEach(() => {
    takeRouteFocus(300);
    takeRouteFocus(310);
  });

  describe("route list", () => {
    it("shows a spinner while the chat's routes load", async () => {
      jest.mocked(getChatRoutes).mockReturnValue(new Promise(() => {}));
      const { view } = renderPopup();
      await view;

      expect(screen.getByText("Add to route")).toBeOnTheScreen();
      expect(screen.getByText("Palace of Culture")).toBeOnTheScreen();
      expect(
        screen.container.queryAll((node) => node.type === "ActivityIndicator"),
      ).toHaveLength(1);
      expect(
        screen.queryByRole("button", { name: "New route with this place" }),
      ).not.toBeOnTheScreen();
    });

    it("shows a load error with a retry", async () => {
      jest
        .mocked(getChatRoutes)
        .mockRejectedValueOnce(axiosError(500, { message: "Routes are down" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Routes are down" }))
        .mockRejectedValueOnce(axiosError(500, { message: "Routes are down" }))
        .mockResolvedValue(axiosResponse([oldTown]));
      const { view } = renderPopup();
      await view;

      expect(await screen.findByText("Routes are down")).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

      expect(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      ).toBeOnTheScreen();
    });

    it("falls back to a generic load error", async () => {
      jest
        .mocked(getChatRoutes)
        .mockRejectedValue(
          axiosError(404, { code: "CHAT_NOT_FOUND", message: "" }),
        );
      const { view } = renderPopup();
      await view;

      expect(
        await screen.findByText(/Request failed|Couldn't load routes/),
      ).toBeOnTheScreen();
    });

    it("lists the planned routes and hides finished ones", async () => {
      jest
        .mocked(getChatRoutes)
        .mockResolvedValue(axiosResponse([oldTown, finished, foodTour]));
      const { view } = renderPopup();
      await view;

      expect(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      ).toBeEnabled();
      expect(row("Food tour")).toBeEnabled();
      expect(
        screen.queryByRole("button", { name: "Add to Last summer" }),
      ).not.toBeOnTheScreen();
      expect(newRouteRow()).toBeEnabled();
    });

    it("says when the chat has no routes", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([]));
      const { view } = renderPopup();
      await view;

      expect(
        await screen.findByText("This chat has no routes yet."),
      ).toBeOnTheScreen();
    });

    it("says when every route is finished", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([finished]));
      const { view } = renderPopup();
      await view;

      expect(
        await screen.findByText("All routes in this chat are finished."),
      ).toBeOnTheScreen();
    });

    it("cannot add anything without a place", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
      const { view } = renderPopup(null);
      await view;

      expect(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      ).toBeDisabled();
      expect(newRouteRow()).toBeDisabled();
      expect(screen.queryByText("Palace of Culture")).not.toBeOnTheScreen();
    });

    it("closes with the close button and the back button", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
      const { view, onClose } = renderPopup();
      await view;

      await fireEvent.press(closeButton());
      await requestPopupClose();

      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  describe("adding to an existing route", () => {
    it("adds the place, closes and offers to open the route at the new stop", async () => {
      const updated = makeRoute({
        id: 300,
        name: "Old Town walk",
        stops: [makeRouteStop({ id: 401 }), makeRouteStop({ id: 402, place })],
      });
      jest
        .mocked(getChatRoutes)
        .mockResolvedValue(axiosResponse([oldTown, foodTour]));
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(updated));
      const { view, onClose } = renderPopup();
      await view;

      await fireEvent.press(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      );

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(addRouteStop).toHaveBeenCalledWith(300, place, "client-1");
      expect(toast.success).toHaveBeenCalledWith("Added to Old Town walk", {
        description: undefined,
        action: { label: "Open", onClick: expect.any(Function) },
      });

      toastAction("success").onClick();

      expect(toast.dismiss).toHaveBeenCalledWith("toast-id");
      expect(takeRouteFocus(300)).toEqual([21.0, 52.23]);
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]",
        params: { routeId: "300" },
      });
    });

    it("focuses the sent place when another stop is last in the reply", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
      jest.mocked(addRouteStop).mockResolvedValue(
        axiosResponse(
          makeRoute({
            id: 300,
            stops: [
              makeRouteStop({ place }),
              makeRouteStop({
                place: makePlace({ latitude: 50, longitude: 19 }),
              }),
            ],
          }),
        ),
      );
      const { view, onClose } = renderPopup();
      await view;

      await fireEvent.press(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      );
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      toastAction("success").onClick();

      expect(takeRouteFocus(300)).toEqual([21.0, 52.23]);
      expect(router.push).toHaveBeenCalled();
    });

    it("locks the popup while a place is being added", async () => {
      jest
        .mocked(getChatRoutes)
        .mockResolvedValue(axiosResponse([oldTown, foodTour]));
      jest.mocked(addRouteStop).mockReturnValue(new Promise(() => {}));
      const { view, onClose } = renderPopup();
      await view;

      await fireEvent.press(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      );

      expect(row("Old Town walk")).toBeBusy();
      expect(screen.getByText("Adding…")).toBeOnTheScreen();
      expect(row("Food tour")).toBeDisabled();
      expect(newRouteRow()).toBeDisabled();
      expect(closeButton()).toBeDisabled();
      await requestPopupClose();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps a route that got finished meanwhile while adding to it", async () => {
      let resolveAdd!: (value: unknown) => void;
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
      jest
        .mocked(addRouteStop)
        .mockReturnValue(
          new Promise((resolve) => (resolveAdd = resolve)) as never,
        );
      const { view } = renderPopup();
      const { queryClient } = await view;
      await fireEvent.press(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      );

      await act(async () => {
        queryClient.setQueryData(
          ["chats", 50, "routes"],
          [{ ...oldTown, finishedOn: "2026-01-15" }],
        );
      });

      expect(row("Old Town walk")).toBeBusy();
      await act(async () => resolveAdd(axiosResponse(makeRoute())));
    });

    it("reports a failed add and refreshes the routes", async () => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
      jest
        .mocked(addRouteStop)
        .mockRejectedValue(axiosError(409, { message: "Route is full" }));
      const { view, onClose } = renderPopup();
      const { queryClient } = await view;
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");

      await fireEvent.press(
        await screen.findByRole("button", { name: "Add to Old Town walk" }),
      );

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Route is full"),
      );
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["chats", 50, "routes"],
        exact: true,
      });
      await waitFor(() => expect(row("Old Town walk")).toBeEnabled());
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("new route with the place", () => {
    beforeEach(() => {
      jest.mocked(getChatRoutes).mockResolvedValue(axiosResponse([oldTown]));
    });

    it("explains the new route and goes back to the list", async () => {
      const { view } = renderPopup();
      await view;
      await fireEvent.press(
        await screen.findByRole("button", {
          name: "New route with this place",
        }),
      );

      expect(
        screen.getByText(
          "Palace of Culture will be its first stop. You and Anna can add places and change the route.",
        ),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "Back" }));

      expect(row("Old Town walk")).toBeOnTheScreen();
    });

    it("creates the route with the place as its first stop", async () => {
      const created = makeRoute({ id: 310, name: "Food walk", stops: [] });
      const withPlace = makeRoute({
        id: 310,
        name: "Food walk",
        stops: [makeRouteStop({ place })],
      });
      jest.mocked(createRoute).mockResolvedValue(axiosResponse(created));
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(withPlace));
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(createRoute).toHaveBeenCalledWith(50, {
        name: "Food walk",
        travelMode: "WALKING",
        message: undefined,
        clientId: "client-1",
      });
      expect(addRouteStop).toHaveBeenCalledWith(310, place, "client-1");
      expect(toast.success).toHaveBeenCalledWith("Added to Food walk", {
        description: undefined,
        action: expect.objectContaining({ label: "Open" }),
      });
      toastAction("success").onClick();
      expect(takeRouteFocus(310)).toEqual([21.0, 52.23]);
    });

    it("tells when the route was created but the place was rejected", async () => {
      jest
        .mocked(createRoute)
        .mockResolvedValue(
          axiosResponse(makeRoute({ id: 310, name: "Food walk" })),
        );
      jest
        .mocked(addRouteStop)
        .mockRejectedValue(
          axiosError(400, { message: "Place is too far away" }),
        );
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith(
        "Created Food walk, but couldn't add the place",
        {
          description: "Place is too far away",
          action: expect.objectContaining({ label: "Open" }),
        },
      );
      toastAction("error").onClick();
      expect(takeRouteFocus(310)).toBeNull();
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]",
        params: { routeId: "310" },
      });
    });

    it("falls back to a generic reason for a rejected place", async () => {
      jest
        .mocked(createRoute)
        .mockResolvedValue(
          axiosResponse(makeRoute({ id: 310, name: "Food walk" })),
        );
      const rejected = axiosError(400, {});
      rejected.message = "";
      jest.mocked(addRouteStop).mockRejectedValue(rejected);
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(toast.error).toHaveBeenCalledWith(
        "Created Food walk, but couldn't add the place",
        expect.objectContaining({ description: "Request failed" }),
      );
    });

    it("warns when it is unknown whether the place was added", async () => {
      jest
        .mocked(createRoute)
        .mockResolvedValue(
          axiosResponse(makeRoute({ id: 310, name: "Food walk" })),
        );
      jest.mocked(addRouteStop).mockRejectedValue(networkError());
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(toast.warning).toHaveBeenCalledWith("Created Food walk", {
        description:
          "Couldn't confirm the place was added. Open the route to check.",
        action: expect.objectContaining({ label: "Open" }),
      });
    });

    it("locks the popup while creating", async () => {
      jest.mocked(createRoute).mockReturnValue(new Promise(() => {}));
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      expect(
        await screen.findByRole("button", { name: "Creating…" }),
      ).toBeDisabled();
      await requestPopupClose();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("stays on the form when the route cannot be created", async () => {
      jest
        .mocked(createRoute)
        .mockRejectedValue(axiosError(400, { message: "Name is taken" }));
      const { view, onClose } = renderPopup();
      await view;
      await screen.findByRole("button", { name: "New route with this place" });

      await createNewRoute();

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Name is taken"),
      );
      expect(onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: "Create and add" }),
      ).toBeEnabled();
    });

    it("closes from the form and reopens on the list", async () => {
      const { view, onClose } = renderPopup();
      await view;
      await fireEvent.press(
        await screen.findByRole("button", {
          name: "New route with this place",
        }),
      );

      await requestPopupClose();

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(row("Old Town walk")).toBeOnTheScreen();
    });

    it("does not create a route when the place went away", async () => {
      const { view } = renderPopup();
      await view;
      await fireEvent.press(
        await screen.findByRole("button", {
          name: "New route with this place",
        }),
      );

      await screen.rerender(
        <AddToRoutePopup
          chat={chat}
          place={null}
          visible
          onClose={jest.fn()}
        />,
      );
      expect(
        screen.getByText("You and Anna can add places and change the route."),
      ).toBeOnTheScreen();
      await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
      await fireEvent.press(
        screen.getByRole("button", { name: "Create and add" }),
      );

      expect(createRoute).not.toHaveBeenCalled();
    });
  });
});
