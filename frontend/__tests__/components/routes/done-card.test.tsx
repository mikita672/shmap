import { fireEvent, render, screen } from "@testing-library/react-native";

import { DoneCard } from "@/components/routes/done-card";
import { makeUser } from "@/test/fixtures";
import { makeCompletion, materialGlyph } from "./routes.helpers";

const me = makeUser({ id: 1, firstName: "Jan" });
const anna = makeUser({ id: 2, firstName: "Anna" });
const ola = makeUser({ id: 3, firstName: "Ola" });
const piotr = makeUser({ id: 4, firstName: "Piotr" });

function avatarSlots() {
  return screen.container
    .queryAll(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.includes("rounded-full bg-action p-0.5"),
    )
    .map((node) => node.props.className.startsWith("-ml-2"));
}

describe("DoneCard", () => {
  it("shows the date, the participants and the visibility", async () => {
    await render(
      <DoneCard
        completion={makeCompletion({
          finishedOn: "2026-01-14",
          participants: [anna, me],
          visibility: "FRIENDS",
          effectiveVisibility: "FRIENDS",
        })}
        myId={1}
      />,
    );

    expect(screen.getByText("Done · 14 Jan 2026")).toBeOnTheScreen();
    expect(screen.getByText("Anna and you")).toBeOnTheScreen();
    expect(
      screen.getByText("Visible to friends of participants"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("group"))).toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("lock"))).not.toBeOnTheScreen();
    expect(avatarSlots()).toEqual([false, true]);
  });

  it("shows at most three overlapping avatars", async () => {
    await render(
      <DoneCard
        completion={makeCompletion({ participants: [me, anna, ola, piotr] })}
        myId={1}
      />,
    );

    expect(avatarSlots()).toEqual([false, true, true]);
    expect(screen.getByText("Anna, Ola and 2 others")).toBeOnTheScreen();
  });

  it("explains when a private participant limits the visibility", async () => {
    await render(
      <DoneCard
        completion={makeCompletion({
          visibility: "EVERYONE",
          effectiveVisibility: "FRIENDS",
        })}
      />,
    );

    expect(
      screen.getByText("Visible to everyone, limited to friends"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("A participant's account is private"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("lock"))).toBeOnTheScreen();
  });

  it("is a read-only card without a handler", async () => {
    await render(<DoneCard completion={makeCompletion()} />);

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(
      screen.queryByLabelText("Edit finished route details"),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("edit"))).not.toBeOnTheScreen();
  });

  it("opens the edit screen when it has a handler", async () => {
    const onPress = jest.fn();
    await render(<DoneCard completion={makeCompletion()} onPress={onPress} />);

    expect(screen.getByText(materialGlyph("edit"))).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Edit finished route details" }),
    );

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
