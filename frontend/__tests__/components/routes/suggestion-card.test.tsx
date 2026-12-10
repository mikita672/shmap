import { fireEvent, render, screen } from "@testing-library/react-native";

import { SuggestionCard } from "@/components/routes/suggestion-card";
import { makePlace } from "@/test/fixtures";
import { makeSuggestion, materialGlyph } from "./routes.helpers";

const suggestion = makeSuggestion({
  category: "MUSEUMS",
  reason: "Anna and Jan both like museums",
  place: makePlace({ name: "National Museum", address: "Aleje 3, Warszawa" }),
});

function addButton() {
  return screen.getByRole("button", {
    name: "Add National Museum to the route",
  });
}

describe("SuggestionCard", () => {
  it("shows the place, its category with the address and the AI's reason", async () => {
    await render(<SuggestionCard suggestion={suggestion} />);

    expect(screen.getByText("National Museum")).toBeOnTheScreen();
    expect(screen.getByText("Museums · Aleje 3, Warszawa")).toBeOnTheScreen();
    expect(
      screen.getByText("Anna and Jan both like museums"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("museum"))).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("shows only the category when the place has no address", async () => {
    await render(
      <SuggestionCard
        suggestion={makeSuggestion({
          category: "PARKS",
          place: makePlace({ address: null }),
        })}
      />,
    );

    expect(screen.getByText("Parks")).toBeOnTheScreen();
  });

  it("opens the details when pressed", async () => {
    const onPress = jest.fn();
    await render(
      <SuggestionCard
        suggestion={suggestion}
        onPress={onPress}
        className="mx-1"
      />,
    );

    const card = screen.getByRole("button", { name: /National Museum/ });
    expect(card.props.className).toContain("mx-1");

    await fireEvent.press(card);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("adds the place with the Add button", async () => {
    const onAdd = jest.fn();
    await render(<SuggestionCard suggestion={suggestion} onAdd={onAdd} />);

    expect(addButton()).toBeEnabled();
    expect(addButton()).toHaveTextContent(/Add$/);
    expect(addButton().props.className).not.toContain("opacity-40");

    await fireEvent.press(addButton());

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("shows a busy Add button while adding", async () => {
    const onAdd = jest.fn();
    await render(
      <SuggestionCard suggestion={suggestion} onAdd={onAdd} isAdding />,
    );

    expect(addButton()).toBeBusy();
    expect(addButton()).toBeDisabled();
    expect(screen.getByText("Adding")).toBeOnTheScreen();
    expect(screen.queryByText(materialGlyph("add"))).not.toBeOnTheScreen();

    await fireEvent.press(addButton());
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("dims a disabled Add button", async () => {
    await render(
      <SuggestionCard suggestion={suggestion} onAdd={jest.fn()} addDisabled />,
    );

    expect(addButton()).toBeDisabled();
    expect(addButton().props.className).toContain("opacity-40");
  });

  it("does not dim the Add button that is adding", async () => {
    await render(
      <SuggestionCard
        suggestion={suggestion}
        onAdd={jest.fn()}
        isAdding
        addDisabled
      />,
    );

    expect(addButton().props.className).not.toContain("opacity-40");
  });
});
