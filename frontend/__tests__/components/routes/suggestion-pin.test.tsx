import { render, screen } from "@testing-library/react-native";

import { SuggestionPin } from "@/components/routes/suggestion-pin";
import { materialGlyph } from "./routes.helpers";

describe("SuggestionPin", () => {
  it("shows the category icon in a small pin by default", async () => {
    await render(<SuggestionPin category="PARKS" />);

    const icon = screen.getByText(materialGlyph("park"));
    expect(icon).toHaveStyle({ fontSize: 18 });
    expect(screen.root?.props.className).toContain("h-8 w-8");
  });

  it("shows a larger pin when selected", async () => {
    await render(<SuggestionPin category="FOOD" selected />);

    const icon = screen.getByText(materialGlyph("restaurant"));
    expect(icon).toHaveStyle({ fontSize: 24 });
    expect(screen.root?.props.className).toContain("h-11 w-11");
  });
});
