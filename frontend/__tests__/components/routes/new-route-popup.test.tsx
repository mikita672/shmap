import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { toast } from "sonner-native";

import {
  NewRoutePopup,
  getNewRouteDescription,
} from "@/components/routes/new-route-popup";
import { createRoute } from "@/lib/api/routes";
import type { ChatResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makeRoute,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import { requestPopupClose } from "./routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));

beforeEach(() => {
  jest.mocked(Crypto.randomUUID).mockReturnValue("client-1");
});

const anna = makeUser({ id: 2, firstName: "Anna" });
const directChat = makeChat({
  id: 50,
  type: "DIRECT",
  name: null,
  members: [anna],
});
const groupChat = makeChat({
  id: 51,
  type: "GROUP",
  name: "Weekend crew",
  members: [anna],
} as Partial<ChatResponse>);

describe("getNewRouteDescription", () => {
  it.each([
    [
      groupChat,
      "Everyone in Weekend crew can add places and change the route.",
    ],
    [directChat, "You and Anna can add places and change the route."],
    [
      makeChat({ type: "DIRECT", name: null, members: [] }),
      "Everyone in this chat can add places and change the route.",
    ],
  ])("describes who can edit the route", (chat, description) => {
    expect(getNewRouteDescription(chat)).toBe(description);
  });
});

describe("NewRoutePopup", () => {
  function renderPopup(visible = true) {
    const onClose = jest.fn();
    const onCreated = jest.fn();
    const view = renderWithProviders(
      <NewRoutePopup
        chat={directChat}
        visible={visible}
        onClose={onClose}
        onCreated={onCreated}
      />,
    );
    return { view, onClose, onCreated };
  }

  it("renders nothing while hidden", async () => {
    const { view } = renderPopup(false);
    await view;

    expect(screen.queryByText("New shared route")).not.toBeOnTheScreen();
  });

  it("creates the route in the chat and hands it over", async () => {
    const route = makeRoute({ id: 301, name: "Food walk" });
    jest.mocked(createRoute).mockResolvedValue(axiosResponse(route));
    const { view, onCreated } = renderPopup();
    const { queryClient } = await view;

    expect(
      screen.getByText("You and Anna can add places and change the route."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
    await fireEvent.press(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0][0]).toEqual(route);
    expect(createRoute).toHaveBeenCalledWith(50, {
      name: "Food walk",
      travelMode: "WALKING",
      message: undefined,
      clientId: "client-1",
    });
    expect(queryClient.getQueryData(["routes", 301])).toEqual(route);
  });

  it("keeps the popup open while the route is being created", async () => {
    jest.mocked(createRoute).mockReturnValue(new Promise(() => {}));
    const { view, onClose } = renderPopup();
    await view;

    await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
    await fireEvent.press(screen.getByRole("button", { name: "Create" }));

    expect(
      await screen.findByRole("button", { name: "Creating…" }),
    ).toBeDisabled();
    await requestPopupClose();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on cancel and on the back button", async () => {
    const { view, onClose } = renderPopup();
    await view;

    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await requestPopupClose();

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows a toast when the route cannot be created", async () => {
    jest
      .mocked(createRoute)
      .mockRejectedValue(axiosError(400, { message: "Name is too long" }));
    const { view, onCreated } = renderPopup();
    await view;

    await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
    await fireEvent.press(screen.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Name is too long"),
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Create" })).toBeEnabled();
  });
});
