import { screen } from "@testing-library/react-native";

import { UnreadDivider } from "@/components/chats/unread-divider";
import { renderWithProviders } from "@/test/utils";

describe("UnreadDivider", () => {
  it("labels where the unread messages start", async () => {
    await renderWithProviders(<UnreadDivider />);

    expect(screen.getByText("Unread messages")).toBeOnTheScreen();
  });
});
