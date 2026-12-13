import { screen, userEvent } from "@testing-library/react-native";

import { SearchField } from "@/components/ui/search-field";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph } from "./ui.helpers";

describe("SearchField", () => {
  it("is a search box with a search icon", async () => {
    await renderWithProviders(<SearchField placeholder="Search friends" />);

    const input = screen.getByRole("searchbox");
    expect(input).toHaveProp("placeholder", "Search friends");
    expect(input).toHaveProp("enterKeyHint", "search");
    expect(input).toHaveProp("autoCapitalize", "none");
    expect(input).toHaveProp("autoCorrect", false);
    expect(screen.getByText(materialGlyph("search"))).toBeOnTheScreen();
  });

  it("reports typed text and shows its value", async () => {
    const onChangeText = jest.fn();
    const view = await renderWithProviders(
      <SearchField placeholder="Search friends" onChangeText={onChangeText} />,
    );

    await userEvent.setup().type(screen.getByRole("searchbox"), "an");
    expect(onChangeText).toHaveBeenLastCalledWith("an");

    await view.rerender(
      <SearchField
        placeholder="Search friends"
        value="ann"
        onChangeText={onChangeText}
      />,
    );
    expect(screen.getByRole("searchbox")).toHaveDisplayValue("ann");
  });

  it("lets props override the defaults", async () => {
    await renderWithProviders(
      <SearchField
        placeholder="Search"
        autoCapitalize="words"
        className="mx-4"
      />,
    );

    expect(screen.getByRole("searchbox")).toHaveProp("autoCapitalize", "words");
  });
});
