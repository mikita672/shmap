import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import {
  RouteActionsMenu,
  hasRouteActions,
} from "@/components/routes/route-actions-menu";
import { deleteRoute, reopenRoute, updateRoute } from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import type { ChatResponse, RouteResponse } from "@/lib/types/api";
import {
  axiosResponse,
  makeChat,
  makeProfile,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import { makeCompletion, requestPopupClose } from "./routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("@/lib/api/users");
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const me = makeProfile({ id: 1 });
const anna = makeUser({ id: 2, firstName: "Anna" });
const directChat = makeChat({ type: "DIRECT", name: null, members: [anna] });
const groupChat = makeChat({
  type: "GROUP",
  name: "Weekend crew",
  members: [anna],
} as Partial<ChatResponse>);
const emptyChat = makeChat({ type: "DIRECT", name: null, members: [] });
const twoStops = [makeRouteStop({ id: 401 }), makeRouteStop({ id: 402 })];
const NOW = new Date(2026, 0, 15, 12, 0).getTime();

const planned = makeRoute({
  id: 300,
  chatId: 50,
  name: "Old Town walk",
  canEdit: true,
  createdBy: makeUser({ id: 1 }),
  stops: twoStops,
});
const done = {
  ...planned,
  completion: makeCompletion({ finishedOn: "2026-01-14" }),
};

function renderMenu(
  route: RouteResponse = planned,
  chatOption: ChatResponse | null = directChat,
) {
  // null stands for "no chat loaded" (undefined would pick the default).
  const chat = chatOption ?? undefined;
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(["users", "me"], me);
  const onClose = jest.fn();
  const onDeleted = jest.fn();
  const view = renderWithProviders(
    <RouteActionsMenu
      route={route}
      chat={chat}
      visible
      onClose={onClose}
      onDeleted={onDeleted}
    />,
    { queryClient },
  );
  return { view, onClose, onDeleted };
}

function item(label: string) {
  return screen.getByRole("menuitem", { name: new RegExp(`^${label}`) });
}

function menuLabels() {
  return screen
    .queryAllByRole("menuitem")
    .map(
      (node) =>
        node.queryAll((child) => child.type === "Text")[0].props.children,
    );
}

describe("hasRouteActions", () => {
  it.each([
    [true, 50, true],
    [false, 50, true],
    [true, null, true],
    [false, null, false],
  ])("canEdit=%p chatId=%p → %p", (canEdit, chatId, expected) => {
    expect(hasRouteActions(makeRoute({ canEdit, chatId }))).toBe(expected);
  });
});

describe("RouteActionsMenu", () => {
  describe("menu", () => {
    it("shows a planned route's actions for an editor", async () => {
      const { view } = renderMenu();
      await view;

      expect(screen.getByText("Old Town walk")).toBeOnTheScreen();
      expect(screen.getByText("Created by you · 2 stops")).toBeOnTheScreen();
      expect(menuLabels()).toEqual([
        "Rename",
        "Mark as done",
        "All routes in this chat",
        "Delete route",
      ]);
      expect(item("Mark as done")).toBeEnabled();
    });

    it("needs two stops before a route can be marked done", async () => {
      const { view } = renderMenu({ ...planned, stops: [twoStops[0]] });
      await view;

      expect(item("Mark as done")).toBeDisabled();
      expect(screen.getByText("Add at least 2 stops")).toBeOnTheScreen();
    });

    it("shows a finished route's actions for an editor", async () => {
      const { view } = renderMenu({
        ...done,
        createdBy: makeUser({ id: 2, firstName: "Anna" }),
      });
      await view;

      expect(
        screen.getByText("Created by Anna · Done 14 Jan"),
      ).toBeOnTheScreen();
      expect(menuLabels()).toEqual([
        "Edit details",
        "Rename",
        "Mark as not done",
        "All routes in this chat",
        "Delete route",
      ]);
    });

    it("shows only the chat's routes to a viewer", async () => {
      const { view } = renderMenu({
        ...planned,
        canEdit: false,
        createdBy: null,
      });
      await view;

      expect(menuLabels()).toEqual(["All routes in this chat"]);
      expect(screen.getByText("2 stops")).toBeOnTheScreen();
    });

    it("offers no chat routes for a route without a chat", async () => {
      const { view } = renderMenu({ ...planned, chatId: null });
      await view;

      expect(menuLabels()).not.toContain("All routes in this chat");
    });

    it("opens the chat's routes", async () => {
      const { view, onClose } = renderMenu();
      await view;

      await fireEvent.press(item("All routes in this chat"));

      expect(onClose).toHaveBeenCalled();
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]/routes",
        params: { chatId: "50" },
      });
    });

    it.each([
      ["Mark as done", planned],
      ["Edit details", done],
    ])("%s opens the finish screen", async (label, route) => {
      const { view, onClose } = renderMenu(route);
      await view;

      await fireEvent.press(item(label));

      expect(onClose).toHaveBeenCalled();
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/route/[routeId]/done",
        params: { routeId: "300" },
      });
    });

    it("closes with the close button and the back button", async () => {
      const { view, onClose } = renderMenu();
      await view;

      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await requestPopupClose();

      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  describe("rename", () => {
    it.each([
      [groupChat, "The new name shows for everyone in Weekend crew."],
      [directChat, "The new name shows for you and Anna."],
      [emptyChat, "The new name shows for everyone in this chat."],
      [null, "The new name shows for everyone in this chat."],
    ])("explains who sees the new name", async (chat, message) => {
      const { view } = renderMenu(planned, chat);
      await view;

      await fireEvent.press(item("Rename"));

      expect(screen.getByText("Rename route")).toBeOnTheScreen();
      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(screen.getByLabelText("Name").props.value).toBe("Old Town walk");
    });

    it("saves a new trimmed name", async () => {
      jest
        .mocked(updateRoute)
        .mockResolvedValue(axiosResponse({ ...planned, name: "Food walk" }));
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Rename"));

      await fireEvent.changeText(screen.getByLabelText("Name"), "  Food walk ");
      await fireEvent.press(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(updateRoute).toHaveBeenCalledWith(300, { name: "Food walk" });
    });

    it("just closes when the name did not change", async () => {
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Rename"));

      await fireEvent(screen.getByLabelText("Name"), "submitEditing");

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(updateRoute).not.toHaveBeenCalled();
    });

    it("does not save an empty name", async () => {
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Rename"));

      await fireEvent.changeText(screen.getByLabelText("Name"), "  ");
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
      await fireEvent(screen.getByLabelText("Name"), "submitEditing");

      expect(onClose).not.toHaveBeenCalled();
      expect(updateRoute).not.toHaveBeenCalled();
    });

    it("locks while saving", async () => {
      jest.mocked(updateRoute).mockReturnValue(new Promise(() => {}));
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Rename"));
      await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
      await fireEvent.press(screen.getByRole("button", { name: "Save" }));

      expect(
        await screen.findByRole("button", { name: "Saving…" }),
      ).toBeDisabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
      await requestPopupClose();
      // A keyboard "done" already on its way still reaches the handler.
      await act(() => screen.getByLabelText("Name").props.onSubmitEditing());

      expect(onClose).not.toHaveBeenCalled();
      expect(updateRoute).toHaveBeenCalledTimes(1);
    });

    it("cancels", async () => {
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Rename"));

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("delete", () => {
    it.each([
      [groupChat, "It's deleted for everyone in Weekend crew."],
      [directChat, "It's deleted for you and Anna."],
      [emptyChat, "It's deleted for everyone in this chat."],
      [null, "It's deleted for everyone in this chat."],
    ])("explains who loses the route", async (chat, message) => {
      const { view } = renderMenu(planned, chat);
      await view;

      await fireEvent.press(item("Delete route"));

      expect(screen.getByText("Delete Old Town walk?")).toBeOnTheScreen();
      expect(screen.getByText(message)).toBeOnTheScreen();
    });

    it("deletes the route and reports it", async () => {
      jest.mocked(deleteRoute).mockResolvedValue(axiosResponse(undefined));
      const { view, onClose, onDeleted } = renderMenu();
      await view;
      await fireEvent.press(item("Delete route"));

      await fireEvent.press(
        screen.getByRole("button", { name: /Delete route/ }),
      );

      await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(deleteRoute).toHaveBeenCalledWith(300);
    });

    it("locks while deleting", async () => {
      jest.mocked(deleteRoute).mockReturnValue(new Promise(() => {}));
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Delete route"));
      await fireEvent.press(
        screen.getByRole("button", { name: /Delete route/ }),
      );

      expect(
        await screen.findByRole("button", { name: /Deleting…/ }),
      ).toBeDisabled();
      await requestPopupClose();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("cannot delete a route without a chat", async () => {
      const { view, onDeleted } = renderMenu({ ...planned, chatId: null });
      await view;
      await fireEvent.press(item("Delete route"));

      await fireEvent.press(
        screen.getByRole("button", { name: /Delete route/ }),
      );

      expect(deleteRoute).not.toHaveBeenCalled();
      expect(onDeleted).not.toHaveBeenCalled();
    });

    it("cancels", async () => {
      const { view, onClose } = renderMenu();
      await view;
      await fireEvent.press(item("Delete route"));

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("mark as not done", () => {
    it("reopens the route", async () => {
      jest.mocked(reopenRoute).mockResolvedValue(axiosResponse(planned));
      const { view, onClose } = renderMenu(done);
      await view;
      await fireEvent.press(item("Mark as not done"));

      expect(
        screen.getByText(
          "Old Town walk goes back to planning. Its date, participants and visibility are cleared.",
        ),
      ).toBeOnTheScreen();
      await fireEvent.press(
        screen.getByRole("button", { name: "Mark as not done" }),
      );

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(reopenRoute).toHaveBeenCalledWith(300);
    });

    it("locks while saving", async () => {
      jest.mocked(reopenRoute).mockReturnValue(new Promise(() => {}));
      const { view, onClose } = renderMenu(done);
      await view;
      await fireEvent.press(item("Mark as not done"));
      await fireEvent.press(
        screen.getByRole("button", { name: "Mark as not done" }),
      );

      expect(
        await screen.findByRole("button", { name: "Saving…" }),
      ).toBeDisabled();
      await requestPopupClose();
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
