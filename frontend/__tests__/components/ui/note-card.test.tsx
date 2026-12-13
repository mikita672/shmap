import { screen } from "@testing-library/react-native";

import { NoteCard } from "@/components/ui/note-card";
import { renderWithProviders } from "@/test/utils";

describe("NoteCard", () => {
  it("shows the title and description", async () => {
    await renderWithProviders(
      <NoteCard
        title="No friends yet"
        description="Add friends to plan routes together"
        className="mx-6"
      />,
    );

    expect(screen.getByText("No friends yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Add friends to plan routes together"),
    ).toBeOnTheScreen();
  });
});
