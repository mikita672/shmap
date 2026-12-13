import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, screen } from "@testing-library/react-native";

import { Composer, type ComposerProps } from "@/components/chats/composer";
import { renderWithProviders } from "@/test/utils";

import { mockViewMeasure } from "./chats.helpers";

async function renderComposer(props: ComposerProps = {}) {
  await renderWithProviders(
    <>
      <Composer {...props} />
      <PortalHost />
    </>,
  );
}

describe("Composer", () => {
  it("sends the trimmed text and clears the input", async () => {
    const onSend = jest.fn();
    await renderComposer({ onSend });

    const input = screen.getByLabelText("Message");
    expect(input).toHaveProp("placeholder", "Message");
    expect(input).toHaveProp("maxLength", 2000);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    await fireEvent.changeText(input, "  See you there  ");
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeEnabled();

    await fireEvent.press(send);

    expect(onSend).toHaveBeenCalledWith("See you there");
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("keeps Send disabled for whitespace-only text", async () => {
    const onSend = jest.fn();
    await renderComposer({ onSend });

    await fireEvent.changeText(screen.getByLabelText("Message"), "   \n ");

    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    await fireEvent.press(send);
    expect(onSend).not.toHaveBeenCalled();
  });

  it("does nothing on send without an onSend handler (read-only composer)", async () => {
    await renderComposer();

    await fireEvent.changeText(screen.getByLabelText("Message"), "Hello");

    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("Hello");
    expect(screen.getByRole("button", { name: "Attach" })).toBeDisabled();
  });

  it("passes the attach actions to the attach menu", async () => {
    mockViewMeasure();
    const onSendPlace = jest.fn();
    const onStartRoute = jest.fn();
    await renderComposer({ onSendPlace, onStartRoute });

    await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: /Send place/ }),
    );
    expect(onSendPlace).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: /Start shared route/ }),
    );
    expect(onStartRoute).toHaveBeenCalledTimes(1);
  });
});
