import { fireEvent, screen } from "@testing-library/react-native";

import { MessageBubble } from "@/components/chats/message-bubble";
import { renderWithProviders } from "@/test/utils";

import { hostsWithClass } from "./chats.helpers";

describe("MessageBubble", () => {
  it("shows an incoming message with its time", async () => {
    await renderWithProviders(
      <MessageBubble text="Hello" time="10:00" isMine={false} />,
    );

    expect(screen.getByText("Hello")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-in-foreground"),
    );
    expect(screen.getByText("10:00")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-in-muted"),
    );
    expect(hostsWithClass("bg-bubble-in")).toHaveLength(1);
    expect(screen.queryByLabelText("Sending")).not.toBeOnTheScreen();
    expect(screen.queryByText("Not sent · Tap to retry")).not.toBeOnTheScreen();
  });

  it("shows my message in the outgoing style", async () => {
    await renderWithProviders(<MessageBubble text="Hi" time="10:05" isMine />);

    expect(screen.getByText("Hi")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-out-foreground"),
    );
    expect(screen.getByText("10:05")).toHaveProp(
      "className",
      expect.stringContaining("text-bubble-out-muted"),
    );
    expect(hostsWithClass("bg-bubble-out")).toHaveLength(1);
  });

  it("shows a clock instead of the time while sending", async () => {
    await renderWithProviders(
      <MessageBubble text="On my way" isMine isPending />,
    );

    expect(screen.getByLabelText("Sending")).toBeOnTheScreen();
    expect(hostsWithClass("opacity-60")).toHaveLength(1);
    expect(screen.queryByText("Not sent · Tap to retry")).not.toBeOnTheScreen();
  });

  it("shows the retry hint when sending failed", async () => {
    await renderWithProviders(
      <MessageBubble text="On my way" isMine isFailed />,
    );

    expect(screen.getByText("Not sent · Tap to retry")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Sending")).not.toBeOnTheScreen();
    expect(hostsWithClass("bg-bubble-out")[0]?.props.className).not.toContain(
      "opacity-",
    );
  });

  it("shows the sender name as a link to their profile", async () => {
    const onSenderPress = jest.fn();
    await renderWithProviders(
      <MessageBubble
        text="Hello"
        time="10:00"
        isMine={false}
        senderName="Anna Nowak"
        onSenderPress={onSenderPress}
      />,
    );

    const sender = screen.getByRole("button", { name: "Anna Nowak" });
    expect(screen.getByHintText("Opens their profile")).toBe(sender);

    await fireEvent.press(sender);
    expect(onSenderPress).toHaveBeenCalledTimes(1);
  });

  it("shows the sender name as plain text without a handler", async () => {
    await renderWithProviders(
      <MessageBubble text="Hello" isMine={false} senderName="Anna Nowak" />,
    );

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(screen.queryByHintText("Opens their profile")).not.toBeOnTheScreen();
  });
});
