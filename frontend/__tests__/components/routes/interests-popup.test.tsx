import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { InterestsPopup } from "@/components/routes/interests-popup";
import { setRouteInterests } from "@/lib/api/routes";
import type { PlaceCategory } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeRoute,
  makeUser,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import { requestPopupClose } from "./routes.helpers";

jest.mock("@/lib/api/routes");

function renderPopup(initial: PlaceCategory[] = []) {
  const onClose = jest.fn();
  const view = renderWithProviders(
    <InterestsPopup
      routeId={300}
      initial={initial}
      visible
      onClose={onClose}
    />,
  );
  return { view, onClose };
}

function chip(label: string) {
  return screen.getByRole("button", { name: label });
}

describe("InterestsPopup", () => {
  it("starts from my current interests", async () => {
    const { view } = renderPopup(["PARKS"]);
    await view;

    expect(screen.getByText("What would you like to visit?")).toBeOnTheScreen();
    expect(chip("Parks")).toBeSelected();
    expect(chip("Museums")).not.toBeSelected();
    expect(screen.getAllByRole("button")).toHaveLength(11 + 2);
  });

  it("saves the toggled categories in the app's order and closes", async () => {
    const saved = makeRoute({
      interests: [
        { user: makeUser({ id: 1 }), categories: ["MUSEUMS", "CAFES"] },
      ],
    });
    jest.mocked(setRouteInterests).mockResolvedValue(axiosResponse(saved));
    const { view, onClose } = renderPopup(["PARKS"]);
    const { queryClient } = await view;

    await fireEvent.press(chip("Cafés"));
    await fireEvent.press(chip("Museums"));
    await fireEvent.press(chip("Parks"));
    expect(chip("Cafés")).toBeSelected();
    expect(chip("Parks")).not.toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(setRouteInterests).toHaveBeenCalledWith(300, ["MUSEUMS", "CAFES"]);
    expect(queryClient.getQueryData(["routes", 300])).toEqual(saved);
  });

  it("locks the choices while saving", async () => {
    jest.mocked(setRouteInterests).mockReturnValue(new Promise(() => {}));
    const { view, onClose } = renderPopup(["PARKS"]);
    await view;

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("button", { name: "Saving…" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByLabelText("Parks")).toBeDisabled();
    await requestPopupClose();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows why saving failed and stays open", async () => {
    jest
      .mocked(setRouteInterests)
      .mockRejectedValue(axiosError(403, { message: "Route is finished" }));
    const { view, onClose } = renderPopup();
    await view;

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Route is finished")).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("falls back to a generic message", async () => {
    jest.mocked(setRouteInterests).mockRejectedValue(new Error(""));
    const { view } = renderPopup();
    await view;

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Couldn't save your interests"),
    ).toBeOnTheScreen();
  });

  it("closes on cancel and on the back button", async () => {
    const { view, onClose } = renderPopup();
    await view;

    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await requestPopupClose();

    expect(onClose).toHaveBeenCalledTimes(2);
    expect(setRouteInterests).not.toHaveBeenCalled();
  });
});
