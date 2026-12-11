import { render, screen } from "@testing-library/react-native";

import { SuggestionsEmpty } from "@/components/routes/suggestions-empty";
import { materialGlyph } from "./routes.helpers";

describe("SuggestionsEmpty", () => {
  it("shows the title, the description and the AI icon", async () => {
    await render(
      <SuggestionsEmpty
        title="No suggestions yet"
        description="Ask AI for places"
      />,
    );

    expect(screen.getByText("No suggestions yet")).toBeOnTheScreen();
    expect(screen.getByText("Ask AI for places")).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("auto-awesome"))).toBeOnTheScreen();
  });
});
