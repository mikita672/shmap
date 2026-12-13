import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, screen } from "@testing-library/react-native";

import {
  AttachMenu,
  type AttachMenuProps,
} from "@/components/chats/attach-menu";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass, mockViewMeasure } from "./chats.helpers";

async function renderMenu(props: AttachMenuProps) {
  await renderWithProviders(
    <>
      <AttachMenu {...props} />
      <PortalHost />
    </>,
  );
}

async function openMenu() {
  await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
  return screen.findByRole("menuitem", { name: /Send place/ });
}

describe("AttachMenu", () => {
  beforeEach(() => {
    mockViewMeasure();
  });

  it("is disabled and stays closed when there is nothing to attach", async () => {
    await renderMenu({});

    const trigger = screen.getByRole("button", { name: "Attach" });
    expect(trigger).toBeDisabled();

    await fireEvent.press(trigger);
    expect(screen.queryByText("Send place")).not.toBeOnTheScreen();
  });

  it("opens a menu with both actions and sends a place", async () => {
    const onSendPlace = jest.fn();
    const onStartRoute = jest.fn();
    await renderMenu({ onSendPlace, onStartRoute });

    await openMenu();
    expect(screen.getByRole("menuitem", { name: /Send place/ })).toBeEnabled();
    expect(
      screen.getByRole("menuitem", { name: /Start shared route/ }),
    ).toBeEnabled();
    expect(hostsWithClass("opacity-50")).toHaveLength(0);

    await fireEvent.press(screen.getByRole("menuitem", { name: /Send place/ }));
    expect(onSendPlace).toHaveBeenCalledTimes(1);
    expect(onStartRoute).not.toHaveBeenCalled();
    expect(screen.queryByText("Send place")).not.toBeOnTheScreen();
  });

  it("starts a shared route from the menu", async () => {
    const onStartRoute = jest.fn();
    await renderMenu({ onSendPlace: jest.fn(), onStartRoute });

    await openMenu();
    await fireEvent.press(
      screen.getByRole("menuitem", { name: /Start shared route/ }),
    );

    expect(onStartRoute).toHaveBeenCalledTimes(1);
  });

  it("dims the action that has no handler", async () => {
    await renderMenu({ onStartRoute: jest.fn() });

    await openMenu();

    expect(screen.getByRole("menuitem", { name: /Send place/ })).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: /Start shared route/ }),
    ).toBeEnabled();
    expect(hostsWithClass("opacity-50")).toHaveLength(1);
  });
});
