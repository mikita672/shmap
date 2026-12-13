import { fireEvent, render, screen } from "@testing-library/react-native";

import { AskPopup } from "@/components/routes/ask-popup";
import type { ChatResponse } from "@/lib/types/api";
import { makeChat, makeUser } from "@/test/fixtures";
import { requestPopupClose } from "./routes.helpers";

const anna = makeUser({ id: 2, firstName: "Anna" });

describe("AskPopup", () => {
  it.each([
    [
      "a group",
      makeChat({
        type: "GROUP",
        name: "Weekend crew",
        members: [anna],
      } as Partial<ChatResponse>),
      "New suggestions replace the current ones for everyone in Weekend crew.",
    ],
    [
      "a direct chat",
      makeChat({ type: "DIRECT", name: null, members: [anna] }),
      "New suggestions replace the current ones for you and Anna.",
    ],
    [
      "a direct chat without the other member",
      makeChat({ type: "DIRECT", name: null, members: [] }),
      "New suggestions replace the current ones for everyone in this chat.",
    ],
    [
      "an unknown chat",
      undefined,
      "New suggestions replace the current ones for everyone in this chat.",
    ],
  ])(
    "warns who loses the current suggestions in %s",
    async (_label, chat, message) => {
      await render(
        <AskPopup
          chat={chat}
          visible
          onClose={jest.fn()}
          onSuggest={jest.fn()}
        />,
      );

      expect(screen.getByText("Ask AI for places")).toBeOnTheScreen();
      expect(screen.getByText(message)).toBeOnTheScreen();
    },
  );

  it("sends the trimmed note and counts its characters", async () => {
    const onSuggest = jest.fn();
    await render(
      <AskPopup visible onClose={jest.fn()} onSuggest={onSuggest} />,
    );
    expect(screen.getByText("0/200")).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByLabelText("Note (optional)"),
      "  cheap  ",
    );
    expect(screen.getByText("9/200")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Suggest" }));

    expect(onSuggest).toHaveBeenCalledWith("cheap");
  });

  it("sends an empty note when none is typed", async () => {
    const onSuggest = jest.fn();
    await render(
      <AskPopup visible onClose={jest.fn()} onSuggest={onSuggest} />,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Suggest" }));

    expect(onSuggest).toHaveBeenCalledWith("");
  });

  it("closes on cancel and on the back button", async () => {
    const onClose = jest.fn();
    await render(<AskPopup visible onClose={onClose} onSuggest={jest.fn()} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await requestPopupClose();

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
