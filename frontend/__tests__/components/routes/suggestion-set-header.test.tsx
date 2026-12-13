import { render, screen } from "@testing-library/react-native";

import { SuggestionSetHeader } from "@/components/routes/suggestion-set-header";
import { makeUser } from "@/test/fixtures";
import { makeSuggestions } from "./routes.helpers";

const SUGGESTED_AT = "2026-01-15T10:00:00Z";
const suggestedAt = new Date(SUGGESTED_AT).getTime();

describe("SuggestionSetHeader", () => {
  it("says who asked and how long ago", async () => {
    jest.spyOn(Date, "now").mockReturnValue(suggestedAt + 5 * 60_000);
    await render(
      <SuggestionSetHeader
        suggestions={makeSuggestions({
          suggestedBy: makeUser({ id: 2, firstName: "Anna" }),
          suggestedAt: SUGGESTED_AT,
        })}
        myId={1}
      />,
    );

    expect(screen.getByText("AI suggestions")).toBeOnTheScreen();
    expect(screen.getByText("· Asked by Anna · 5m ago")).toBeOnTheScreen();
  });

  it("says you asked just now", async () => {
    jest.spyOn(Date, "now").mockReturnValue(suggestedAt + 20_000);
    await render(
      <SuggestionSetHeader
        suggestions={makeSuggestions({
          suggestedBy: makeUser({ id: 1 }),
          suggestedAt: SUGGESTED_AT,
        })}
        myId={1}
      />,
    );

    expect(screen.getByText("· Asked by you · just now")).toBeOnTheScreen();
  });

  it("quotes the note that came with the request", async () => {
    jest.spyOn(Date, "now").mockReturnValue(suggestedAt);
    await render(
      <SuggestionSetHeader
        suggestions={makeSuggestions({ note: "rainy day" })}
      />,
    );

    expect(screen.getByText("“rainy day”")).toBeOnTheScreen();
  });

  it("shows no note when there is none", async () => {
    jest.spyOn(Date, "now").mockReturnValue(suggestedAt);
    await render(
      <SuggestionSetHeader suggestions={makeSuggestions({ note: null })} />,
    );

    expect(screen.queryByText(/“/)).not.toBeOnTheScreen();
  });
});
