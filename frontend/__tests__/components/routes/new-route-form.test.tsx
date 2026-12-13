import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { NewRouteForm } from "@/components/routes/new-route-form";

function renderForm(
  props: Partial<React.ComponentProps<typeof NewRouteForm>> = {},
) {
  const onSubmit = jest.fn();
  const onCancel = jest.fn();
  const view = render(
    <NewRouteForm
      description="You and Anna can add places and change the route."
      isPending={false}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { view, onSubmit, onCancel };
}

function createButton(label = "Create") {
  return screen.getByRole("button", { name: label });
}

describe("NewRouteForm", () => {
  it("shows the description and a disabled Create button until a name is typed", async () => {
    const { view } = renderForm();
    await view;

    expect(screen.getByText("New shared route")).toBeOnTheScreen();
    expect(
      screen.getByText("You and Anna can add places and change the route."),
    ).toBeOnTheScreen();
    expect(createButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText("Name"), "   ");
    expect(createButton()).toBeDisabled();
  });

  it("submits the trimmed name, the travel mode and the trimmed message", async () => {
    const { view, onSubmit } = renderForm();
    await view;

    await fireEvent.changeText(screen.getByLabelText("Name"), "  Food walk  ");
    await fireEvent.changeText(
      screen.getByLabelText("Message (optional)"),
      "  Let's go!  ",
    );
    await fireEvent.press(screen.getByRole("tab", { name: "Driving" }));
    await fireEvent.press(createButton());

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Food walk",
      travelMode: "DRIVING",
      message: "Let's go!",
    });
  });

  it("walks by default and leaves out a blank message", async () => {
    const { view, onSubmit } = renderForm();
    await view;

    await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");
    await fireEvent.changeText(
      screen.getByLabelText("Message (optional)"),
      "   ",
    );
    await fireEvent(screen.getByLabelText("Name"), "submitEditing");

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Food walk",
      travelMode: "WALKING",
      message: undefined,
    });
  });

  it("does not submit an empty name from the keyboard", async () => {
    const { view, onSubmit } = renderForm();
    await view;

    await fireEvent(screen.getByLabelText("Name"), "submitEditing");

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("locks the form while the route is being created", async () => {
    const { view, onSubmit, onCancel } = renderForm();
    await view;
    await fireEvent.changeText(screen.getByLabelText("Name"), "Food walk");

    await screen.rerender(
      <NewRouteForm
        description="desc"
        isPending
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    expect(createButton("Creating…")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByLabelText("Name")).not.toBeEnabled();
    expect(screen.getByLabelText("Message (optional)")).not.toBeEnabled();
    expect(screen.getByRole("tab", { name: "Driving" })).toBeDisabled();

    // A keyboard "done" that was already on its way still reaches the handler.
    await act(() => screen.getByLabelText("Name").props.onSubmitEditing());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("uses custom labels and cancels", async () => {
    const { view, onCancel } = renderForm({
      submitLabel: "Create and add",
      cancelLabel: "Back",
    });
    await view;

    expect(createButton("Create and add")).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: "Back" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
