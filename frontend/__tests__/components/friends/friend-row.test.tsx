import { fireEvent, render, screen } from "@testing-library/react-native";

import { FriendRow } from "@/components/friends/friend-row";

const base = { name: "Anna Nowak", subtitle: "@anna" };

describe("FriendRow", () => {
  it("shows the name and subtitle and opens the row on press", async () => {
    const onPress = jest.fn();
    await render(<FriendRow variant="plain" {...base} onPress={onPress} />);

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /Anna Nowak/ }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("calls onLongPress on a long press", async () => {
    const onLongPress = jest.fn();
    await render(
      <FriendRow
        variant="plain"
        {...base}
        onPress={jest.fn()}
        onLongPress={onLongPress}
      />,
    );

    await fireEvent(
      screen.getByRole("button", { name: /Anna Nowak/ }),
      "longPress",
    );
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("is not a button when it has no press handler", async () => {
    await render(<FriendRow variant="plain" {...base} />);

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("keeps a long-press-only row enabled without the button role", async () => {
    const onLongPress = jest.fn();
    await render(
      <FriendRow variant="plain" {...base} onLongPress={onLongPress} />,
    );

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    await fireEvent(screen.getByText("Anna Nowak"), "longPress");
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("does not show the verified tick for unverified users", async () => {
    await render(<FriendRow variant="plain" {...base} />);

    expect(screen.queryByLabelText("Verified account")).not.toBeOnTheScreen();
  });

  it("opens and closes the verified popup from the tick", async () => {
    await render(<FriendRow variant="plain" {...base} verified />);

    expect(
      screen.queryByText(
        "Shmap confirmed that this account belongs to Anna Nowak",
      ),
    ).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Verified account" }),
    );
    expect(
      screen.getByText(
        "Shmap confirmed that this account belongs to Anna Nowak",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(
      screen.queryByText(
        "Shmap confirmed that this account belongs to Anna Nowak",
      ),
    ).not.toBeOnTheScreen();
  });

  describe("actions variant", () => {
    it("messages and opens more actions", async () => {
      const onMessage = jest.fn();
      const onMore = jest.fn();
      await render(
        <FriendRow
          variant="actions"
          {...base}
          onMessage={onMessage}
          onMore={onMore}
        />,
      );

      await fireEvent.press(
        screen.getByRole("button", { name: "Message Anna Nowak" }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "More actions for Anna Nowak" }),
      );

      expect(onMessage).toHaveBeenCalledTimes(1);
      expect(onMore).toHaveBeenCalledTimes(1);
    });

    it("disables Message when there is no message handler", async () => {
      await render(
        <FriendRow variant="actions" {...base} onMore={jest.fn()} />,
      );

      expect(
        screen.getByRole("button", { name: "Message Anna Nowak" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "More actions for Anna Nowak" }),
      ).toBeEnabled();
    });

    it("disables both buttons while the row is disabled", async () => {
      const onMessage = jest.fn();
      const onMore = jest.fn();
      await render(
        <FriendRow
          variant="actions"
          {...base}
          disabled
          onMessage={onMessage}
          onMore={onMore}
        />,
      );

      const message = screen.getByRole("button", {
        name: "Message Anna Nowak",
      });
      const more = screen.getByRole("button", {
        name: "More actions for Anna Nowak",
      });
      expect(message).toBeDisabled();
      expect(more).toBeDisabled();

      await fireEvent.press(message);
      await fireEvent.press(more);
      expect(onMessage).not.toHaveBeenCalled();
      expect(onMore).not.toHaveBeenCalled();
    });
  });

  describe("request variant", () => {
    it("accepts and declines", async () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      await render(
        <FriendRow
          variant="request"
          {...base}
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );

      await fireEvent.press(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Decline Anna Nowak" }),
      );

      expect(onAccept).toHaveBeenCalledTimes(1);
      expect(onDecline).toHaveBeenCalledTimes(1);
    });

    it("disables both buttons while disabled", async () => {
      await render(
        <FriendRow
          variant="request"
          {...base}
          disabled
          onAccept={jest.fn()}
          onDecline={jest.fn()}
        />,
      );

      expect(
        screen.getByRole("button", { name: "Accept Anna Nowak" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Decline Anna Nowak" }),
      ).toBeDisabled();
    });
  });

  describe("sent variant", () => {
    it("shows Cancel by default and cancels the request", async () => {
      const onCancel = jest.fn();
      await render(<FriendRow variant="sent" {...base} onCancel={onCancel} />);

      const button = screen.getByRole("button", {
        name: "Cancel request to Anna Nowak",
      });
      expect(button).toHaveTextContent("Cancel");

      await fireEvent.press(button);
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("uses a custom label and can be disabled", async () => {
      await render(
        <FriendRow
          variant="sent"
          {...base}
          label="Requested"
          disabled
          onCancel={jest.fn()}
        />,
      );

      const button = screen.getByRole("button", {
        name: "Cancel request to Anna Nowak",
      });
      expect(button).toHaveTextContent("Requested");
      expect(button).toBeDisabled();
    });
  });

  describe("suggestion variant", () => {
    it("adds and dismisses", async () => {
      const onAdd = jest.fn();
      const onDismiss = jest.fn();
      await render(
        <FriendRow
          variant="suggestion"
          {...base}
          onAdd={onAdd}
          onDismiss={onDismiss}
        />,
      );

      await fireEvent.press(
        screen.getByRole("button", { name: "Add Anna Nowak" }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Dismiss Anna Nowak" }),
      );

      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("disables both buttons while disabled", async () => {
      await render(
        <FriendRow
          variant="suggestion"
          {...base}
          disabled
          onAdd={jest.fn()}
          onDismiss={jest.fn()}
        />,
      );

      expect(
        screen.getByRole("button", { name: "Add Anna Nowak" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Dismiss Anna Nowak" }),
      ).toBeDisabled();
    });
  });

  it.each([
    ["add", "Add Anna Nowak", "Add"],
    ["accept", "Accept Anna Nowak", "Accept"],
    ["unblock", "Unblock Anna Nowak", "Unblock"],
  ] as const)(
    "%s variant calls its single action",
    async (variant, name, label) => {
      const action = jest.fn();
      const props =
        variant === "add"
          ? { variant, onAdd: action }
          : variant === "accept"
            ? { variant, onAccept: action }
            : { variant, onUnblock: action };
      await render(<FriendRow {...base} {...props} />);

      const button = screen.getByRole("button", { name });
      expect(button).toHaveTextContent(label);
      await fireEvent.press(button);
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["add", { variant: "add", onAdd: jest.fn() }, "Add Anna Nowak"],
    ["accept", { variant: "accept", onAccept: jest.fn() }, "Accept Anna Nowak"],
    [
      "unblock",
      { variant: "unblock", onUnblock: jest.fn() },
      "Unblock Anna Nowak",
    ],
  ] as const)("%s variant can be disabled", async (_variant, props, name) => {
    await render(<FriendRow {...base} {...props} disabled />);

    expect(screen.getByRole("button", { name })).toBeDisabled();
  });

  it("friends variant shows a Friends label without buttons", async () => {
    await render(<FriendRow variant="friends" {...base} />);

    expect(screen.getByText("Friends")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("plain variant has no trailing content", async () => {
    await render(<FriendRow variant="plain" {...base} />);

    expect(screen.queryByText("Friends")).not.toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });
});
